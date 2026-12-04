#include "httplib.h"
#include "json.hpp"

#include <atomic>
#include <cstdlib>
#include <fstream>
#include <iomanip>
#include <iostream>
#include <sstream>
#include <string>
#include <vector>
#include <map>
#include <algorithm>
#include <cctype>
#include <cstdio>
#include <curl/curl.h>
#include <filesystem>
#include <cstring>
#include <cstdint>
#include <mutex>
#include <unordered_map>
#include <chrono>
#include <random>
#ifdef _WIN32
#include <windows.h>
#include <bcrypt.h>
#else
#include <openssl/evp.h>
#include <openssl/rand.h>
#endif

using json = nlohmann::json;

static bool useDataDirectory = false;

static std::string productsFilePath() {
    const char* dataDir = std::getenv("DATA_DIR");
    if (useDataDirectory && dataDir && *dataDir)
        return std::string(dataDir) + "/products.json";
    return "./public/products.json";
}
std::atomic<int> nextOrder{1001};

json loadProducts() {
    const std::string path = productsFilePath();
    std::ifstream file(path);
    if (!file.is_open()) throw std::runtime_error("Cannot open products.json at " + path);

    json data;
    file >> data;
    if (!data.is_object() || !data.contains("products") || !data["products"].is_array())
        throw std::runtime_error("Invalid products.json structure");

    if (!data.contains("categories") || !data["categories"].is_array())
        data["categories"] = json::array();
    return data;
}

bool saveProducts(const json& data) {
    const std::string path = productsFilePath();
    const std::string tempFile = path + ".tmp";
    {
        std::ofstream file(tempFile, std::ios::trunc);
        if (!file.is_open()) return false;
        file << std::setw(4) << data << '\n';
        if (!file.good()) return false;
    }
    std::remove(path.c_str());
    return std::rename(tempFile.c_str(), path.c_str()) == 0;
}


static std::string accountsFilePath() {
    const char* dataDir = std::getenv("DATA_DIR");
    return (dataDir && *dataDir) ? std::string(dataDir) + "/accounts.json" : "./data/accounts.json";
}
static std::string ordersFilePath() {
    const char* dataDir = std::getenv("DATA_DIR");
    return (dataDir && *dataDir) ? std::string(dataDir) + "/orders.json" : "./data/orders.json";
}
static std::string supportTicketsFilePath() {
    const char* dataDir = std::getenv("DATA_DIR");
    return (dataDir && *dataDir) ? std::string(dataDir) + "/support_tickets.json" : "./data/support_tickets.json";
}
static std::mutex supportMutex;
static std::mutex supportRateMutex;
static std::unordered_map<std::string, std::vector<int64_t>> supportRateHits;
static json loadSupportTickets() {
    std::ifstream f(supportTicketsFilePath());
    if (!f) return json::array();
    json data; f >> data;
    if (!data.is_array()) throw std::runtime_error("Support ticket database is invalid.");
    return data;
}
static std::mutex accountMutex;
static std::mutex sessionMutex;
static std::unordered_map<std::string, std::pair<int64_t, int>> accountSessions; // token -> (expiry, user id)

static json loadAccounts() {
    std::ifstream f(accountsFilePath());
    if (!f.is_open()) return json{{"users", json::array()}};
    json d; f >> d;
    if (!d.is_object() || !d.contains("users") || !d["users"].is_array())
        throw std::runtime_error("Account database is invalid.");
    return d;
}
static bool saveJsonFile(const std::string& path, const json& data) {
    std::error_code ec;
    std::filesystem::create_directories(std::filesystem::path(path).parent_path(), ec);
    const std::string tmp = path + ".tmp";
    { std::ofstream f(tmp, std::ios::trunc); if (!f) return false; f << std::setw(2) << data << '\n'; if (!f.good()) return false; }
    std::remove(path.c_str());
    return std::rename(tmp.c_str(), path.c_str()) == 0;
}
static std::string hexEncode(const unsigned char* data, size_t n) {
    static const char* h = "0123456789abcdef"; std::string out; out.reserve(n*2);
    for (size_t i=0;i<n;++i) { out.push_back(h[data[i]>>4]); out.push_back(h[data[i]&15]); } return out;
}
static bool randomBytes(unsigned char* out, size_t n) {
#ifdef _WIN32
    return BCryptGenRandom(nullptr, out, static_cast<ULONG>(n), BCRYPT_USE_SYSTEM_PREFERRED_RNG) == 0;
#else
    return RAND_bytes(out, static_cast<int>(n)) == 1;
#endif
}
static std::string passwordHash(const std::string& password, const std::string& saltHex) {
    std::vector<unsigned char> salt; salt.reserve(saltHex.size()/2);
    for (size_t i=0;i+1<saltHex.size();i+=2) salt.push_back(static_cast<unsigned char>(std::stoul(saltHex.substr(i,2), nullptr, 16)));
    unsigned char out[32]{};
#ifdef _WIN32
    BCRYPT_ALG_HANDLE alg = nullptr;
    if (BCryptOpenAlgorithmProvider(&alg, BCRYPT_SHA256_ALGORITHM, nullptr, BCRYPT_ALG_HANDLE_HMAC_FLAG) != 0)
        throw std::runtime_error("Password hashing provider unavailable.");
    NTSTATUS st = BCryptDeriveKeyPBKDF2(alg,
        reinterpret_cast<PUCHAR>(const_cast<char*>(password.data())), static_cast<ULONG>(password.size()),
        salt.data(), static_cast<ULONG>(salt.size()), 160000, out, sizeof(out), 0);
    BCryptCloseAlgorithmProvider(alg, 0);
    if (st != 0) throw std::runtime_error("Password hashing failed.");
#else
    if (PKCS5_PBKDF2_HMAC(password.data(), static_cast<int>(password.size()), salt.data(), static_cast<int>(salt.size()), 160000, EVP_sha256(), sizeof(out), out) != 1)
        throw std::runtime_error("Password hashing failed.");
#endif
    return hexEncode(out, sizeof(out));
}
static std::string newToken() { unsigned char b[32]{}; if (!randomBytes(b,sizeof(b))) throw std::runtime_error("Secure random generator unavailable."); return hexEncode(b,sizeof(b)); }
static int64_t unixNow() { return std::chrono::duration_cast<std::chrono::seconds>(std::chrono::system_clock::now().time_since_epoch()).count(); }
static std::string lowerTrim(std::string v) {
    auto a=v.find_first_not_of(" \t\r\n"), b=v.find_last_not_of(" \t\r\n");
    v = (a==std::string::npos) ? "" : v.substr(a,b-a+1);
    std::transform(v.begin(),v.end(),v.begin(),[](unsigned char c){return static_cast<char>(std::tolower(c));}); return v;
}
static std::string cookieValue(const httplib::Request& req, const std::string& name) {
    const std::string c=req.get_header_value("Cookie"); size_t pos=0;
    while(pos<c.size()) { size_t end=c.find(';',pos); if(end==std::string::npos)end=c.size(); std::string part=c.substr(pos,end-pos); while(!part.empty() && part.front()==' ') part.erase(part.begin()); size_t eq=part.find('=');
        if(eq!=std::string::npos && part.substr(0,eq)==name) return part.substr(eq+1);
        pos=end+1;
    }
    return "";
}
static int sessionUserId(const httplib::Request& req) {
    const std::string token=cookieValue(req,"sm_session"); if(token.empty()) return 0;
    std::lock_guard<std::mutex> lock(sessionMutex); auto it=accountSessions.find(token);
    if(it==accountSessions.end()) return 0;
    if(it->second.first<unixNow()){accountSessions.erase(it);return 0;}
    return it->second.second;
}
static void setSessionCookie(const httplib::Request& req, httplib::Response& res, const std::string& token) {
    std::string cookie="sm_session="+token+"; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800";
    if(req.get_header_value("X-Forwarded-Proto")=="https") cookie += "; Secure";
    res.set_header("Set-Cookie",cookie);
}
static void clearSessionCookie(httplib::Response& res) { res.set_header("Set-Cookie","sm_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0"); }
static json publicUser(const json& u) { return json{{"id",u.value("id",0)},{"name",u.value("name","")},{"email",u.value("email","")},{"createdAt",u.value("createdAt","")}}; }


void jsonError(httplib::Response& res, int status, const std::string& message);

bool requireAdminAuth(const httplib::Request& req, httplib::Response& res) {
    const char* expected = std::getenv("ADMIN_API_KEY");
    if (!expected || !*expected) {
        jsonError(res, 503, "Admin access is not configured. Set ADMIN_API_KEY in Hostless.");
        return false;
    }
    const std::string supplied = req.get_header_value("X-Admin-Key");
    const std::string wanted(expected);
    unsigned char diff = static_cast<unsigned char>(supplied.size() ^ wanted.size());
    const size_t n = (std::max)(supplied.size(), wanted.size());
    for (size_t i = 0; i < n; ++i) {
        const unsigned char a = i < supplied.size() ? static_cast<unsigned char>(supplied[i]) : 0;
        const unsigned char b = i < wanted.size() ? static_cast<unsigned char>(wanted[i]) : 0;
        diff |= static_cast<unsigned char>(a ^ b);
    }
    if (diff != 0) {
        jsonError(res, 401, "Admin authentication required.");
        return false;
    }
    return true;
}

void jsonError(httplib::Response& res, int status, const std::string& message) {
    res.status = status;
    res.set_content(json{{"error", message}}.dump(2), "application/json; charset=utf-8");
}

json getGames(bool includeHidden = false) {
    json data = loadProducts();
    json result = json::array();

    for (const auto& game : data["products"]) {
        if (!includeHidden && game.value("hidden", false)) continue;
        json genres = game.value("genres", json::array());
        if (!genres.is_array()) genres = json::array();

        std::string primaryGenre = "Uncategorized";
        if (!genres.empty() && genres[0].is_string()) primaryGenre = genres[0].get<std::string>();

        result.push_back({
            {"id", game.value("id", 0)},
            {"hidden", game.value("hidden", false)},
            {"n", game.value("name", "Unknown Game")},
            {"g", primaryGenre},
            {"genres", genres},
            {"p", game.value("price", 0.0)},
            {"o", game.value("oldPrice", 0.0)},
            {"regionalPrices", game.value("regionalPrices", json::object())},
            {"a", game.value("colorA", "#ffc81e")},
            {"b", game.value("colorB", "#151515")},
            {"appId", game.value("appId", "")},
            {"steamAppId", game.value("steamAppId", game.value("appId", ""))},
            {"steamCategories", game.value("steamCategories", json::array())},
            {"requirements", game.value("requirements", json::object())},
            {"screenshots", game.value("screenshots", game.value("images", json::array()))},
            {"image", game.value("image", "")},
            {"images", game.value("images", json::array())},
            {"description", game.value("description", "")},
            {"releaseDate", game.value("releaseDate", "")},
            {"steamUrl", game.value("steamUrl", "")},
            {"steamDbUrl", game.value("steamDbUrl", "")}
        });
    }
    // Gift-card denominations are exposed as catalog items so the existing ID-based cart stays compatible.
    if (data.contains("giftCards") && data["giftCards"].is_array()) {
        for (const auto& card : data["giftCards"]) {
            if (!card.is_object()) continue;
            const std::string title = card.value("title", "Steam Wallet Gift Card");
            const std::string region = card.value("region", "EG");
            if (!card.contains("denominations") || !card["denominations"].is_array()) continue;
            size_t denominationIndex = 0;
            for (const auto& denom : card["denominations"]) {
                const int virtualId = 900000 + card.value("id", 0) * 1000 + static_cast<int>(denominationIndex++);
                if (!denom.is_object()) continue;
                const double price = denom.value("priceUsd", 0.0);
                if (price <= 0) continue;
                const int value = denom.value("value", 0);
                const std::string currency = denom.value("currency", "USD");
                result.push_back({
                    {"id", virtualId}, {"n", title + " — " + std::to_string(value) + " " + currency},
                    {"g", "Steam Gift Card"}, {"genres", json::array({"Steam Gift Card"})},
                    {"p", price}, {"o", 0}, {"regionalPrices", json::object()},
                    {"a", "#ffc81e"}, {"b", "#151515"}, {"appId", ""}, {"steamAppId", ""},
                    {"image", card.value("image", "")}, {"images", json::array()},
                    {"description", "Steam Wallet digital gift card · " + region},
                    {"releaseDate", ""}, {"steamUrl", ""}, {"steamDbUrl", ""},
                    {"productType", "giftcard"}, {"giftRegion", region}, {"giftValue", value},
                    {"giftCurrency", currency}
                });
            }
        }
    }
    return result;
}

const json* findGame(const json& games, int id) {
    for (const auto& game : games)
        if (game.value("id", 0) == id) return &game;
    return nullptr;
}

json normalizeGame(const json& input, int id) {
    if (!input.is_object()) throw std::runtime_error("Invalid game data");

    const std::string name = input.value("name", "");
    if (name.empty()) throw std::runtime_error("Game name is required");

    double price = input.value("price", 0.0);
    double oldPrice = input.value("oldPrice", 0.0);
    if (price < 0 || oldPrice < 0) throw std::runtime_error("Prices cannot be negative");

    json steamMin = input.value("steamMinPrices", json::object());
    if (!steamMin.is_object()) steamMin = json::object();

    json regPrices = json::object();
    json rawReg = input.value("regionalPrices", json::object());
    const char* regions[3] = {"EG", "IN", "UA"};
    for (const char* r : regions) {
        std::string regKey(r);
        double val = -1.0;
        if (rawReg.is_object() && rawReg.contains(regKey) && !rawReg[regKey].is_null() && rawReg[regKey].is_number()) {
            val = rawReg[regKey].get<double>();
        }
        if (val >= 0.0) {
            if (steamMin.contains(regKey) && steamMin[regKey].is_number()) {
                double minAllowed = steamMin[regKey].get<double>();
                if (minAllowed > 0.0 && val + 1e-6 < minAllowed) {
                    throw std::runtime_error("Price for " + regKey + " cannot be lower than Steam price ($" + std::to_string(minAllowed) + ").");
                }
            }
            regPrices[regKey] = val;
        }
    }

    json genres = input.value("genres", json::array());
    if (genres.is_string()) genres = json::array({genres});
    if (!genres.is_array()) genres = json::array();

    json cleanGenres = json::array();
    for (const auto& item : genres) {
        if (item.is_string()) {
            std::string genre = item.get<std::string>();
            if (!genre.empty() &&
                std::find(cleanGenres.begin(), cleanGenres.end(), genre) == cleanGenres.end())
                cleanGenres.push_back(genre);
        }
    }

    return {
        {"id", id},
        {"name", name},
        {"price", price},
        {"oldPrice", oldPrice},
        {"regionalPrices", regPrices},
        {"steamMinPrices", steamMin},
        {"genres", cleanGenres},
        {"image", input.value("image", "")},
        {"images", input.value("images", json::array())},
        {"description", input.value("description", "")},
        {"releaseDate", input.value("releaseDate", "")},
        {"appId", input.value("appId", input.value("steamAppId", ""))},
        {"steamAppId", input.value("steamAppId", input.value("appId", ""))},
        {"steamCategories", [&]() {
            json rawCats = input.value("steamCategories", json::array());
            json cleanCats = json::array();
            if (rawCats.is_array()) {
                for (const auto& c : rawCats) {
                    if (c.is_string() && std::find(cleanCats.begin(), cleanCats.end(), c) == cleanCats.end())
                        cleanCats.push_back(c);
                }
            }
            return cleanCats;
        }()},
        {"requirements", input.value("requirements", json::object())},
        {"screenshots", input.value("screenshots", input.value("images", json::array()))},
        {"steamUrl", input.value("steamUrl", "")},
        {"steamDbUrl", input.value("steamDbUrl", "")},
        {"colorA", input.value("colorA", "#ffc81e")},
        {"colorB", input.value("colorB", "#151515")}
    };
}

void refreshCategoryList(json& data) {
    json categories = json::array();
    for (const auto& game : data["products"]) {
        if (!game.contains("genres") || !game["genres"].is_array()) continue;
        for (const auto& genre : game["genres"]) {
            if (genre.is_string() &&
                std::find(categories.begin(), categories.end(), genre) == categories.end())
                categories.push_back(genre);
        }
    }
    data["categories"] = categories;
}


static size_t curlWriteCallback(void* contents, size_t size, size_t nmemb, void* userp) {
    const size_t total = size * nmemb;
    static_cast<std::string*>(userp)->append(static_cast<char*>(contents), total);
    return total;
}

std::string winHttpGetHttps(const std::wstring& host, const std::wstring& path) {
    // All current upstream hosts and paths are ASCII, so a narrow conversion is sufficient.
    const std::string url = "https://" + std::string(host.begin(), host.end()) +
                            std::string(path.begin(), path.end());
    CURL* curl = curl_easy_init();
    if (!curl) throw std::runtime_error("Could not initialize HTTPS client.");
    std::string body;
    curl_easy_setopt(curl, CURLOPT_URL, url.c_str());
    curl_easy_setopt(curl, CURLOPT_FOLLOWLOCATION, 1L);
    curl_easy_setopt(curl, CURLOPT_CONNECTTIMEOUT, 10L);
    curl_easy_setopt(curl, CURLOPT_TIMEOUT, 25L);
    curl_easy_setopt(curl, CURLOPT_USERAGENT, "ShadowMarkStore/1.0");
    curl_easy_setopt(curl, CURLOPT_WRITEFUNCTION, curlWriteCallback);
    curl_easy_setopt(curl, CURLOPT_WRITEDATA, &body);
    const CURLcode result = curl_easy_perform(curl);
    long status = 0;
    curl_easy_getinfo(curl, CURLINFO_RESPONSE_CODE, &status);
    curl_easy_cleanup(curl);
    if (result != CURLE_OK)
        throw std::runtime_error(std::string("HTTPS request failed: ") + curl_easy_strerror(result));
    if (status != 200)
        throw std::runtime_error("Remote server returned HTTP " + std::to_string(status) + ".");
    if (body.empty()) throw std::runtime_error("Remote server returned an empty response.");
    return body;
}

std::string fetchSteamAppDetails(const std::string& appId) {
    std::wstring path = L"/api/appdetails?appids=";
    for (char c : appId) path.push_back(static_cast<wchar_t>(c));
    path += L"&l=english&cc=us";
    return winHttpGetHttps(L"store.steampowered.com", path);
}

std::string trimAppId(const std::string& raw) {
    std::string digits;
    for (char c : raw) {
        if (std::isdigit(static_cast<unsigned char>(c))) digits.push_back(c);
        else if (!digits.empty()) break;
    }
    if (digits.empty()) throw std::runtime_error("Enter a valid Steam App ID or Steam Store URL.");
    return digits;
}

json importSteamGame(const std::string& rawId) {
    const std::string appId = trimAppId(rawId);
    json response = json::parse(fetchSteamAppDetails(appId));
    const std::string key = appId;
    if (!response.contains(key) || !response[key].is_object() ||
        !response[key].value("success", false) || !response[key].contains("data"))
        throw std::runtime_error("Steam could not find a public store page for this App ID.");

    const json& data = response[key]["data"];
    if (data.value("type", std::string("")) != "game")
        throw std::runtime_error("This Steam App ID is not a game.");

    json genres = json::array();
    if (data.contains("genres") && data["genres"].is_array()) {
        for (const auto& item : data["genres"])
            if (item.contains("description")) genres.push_back(item["description"]);
    }

    json categories = json::array();
    if (data.contains("categories") && data["categories"].is_array()) {
        for (const auto& item : data["categories"])
            if (item.contains("description")) categories.push_back(item["description"]);
    }

    json screenshots = json::array();
    if (data.contains("screenshots") && data["screenshots"].is_array()) {
        for (const auto& item : data["screenshots"]) {
            if (item.contains("path_full") && item["path_full"].is_string())
                screenshots.push_back(item["path_full"]);
        }
    }

    json requirements = json::object();
    if (data.contains("pc_requirements")) requirements["pc"] = data["pc_requirements"];

    std::string description = data.value("short_description", std::string(""));
    if (description.empty()) description = data.value("about_the_game", std::string(""));

    json platforms = json::array();
    if (data.contains("platforms") && data["platforms"].is_object()) {
        for (const auto& key : {"windows", "mac", "linux"}) {
            if (data["platforms"].value(key, false)) platforms.push_back(key);
        }
    }
    auto firstString = [&](const char* key) -> std::string {
        if (!data.contains(key) || !data[key].is_array() || data[key].empty()) return "";
        return data[key][0].is_string() ? data[key][0].get<std::string>() : "";
    };
    std::string trailerUrl;
    std::string trailerThumbnail;
    if (data.contains("movies") && data["movies"].is_array() && !data["movies"].empty()) {
        const auto& movie = data["movies"][0];
        if (movie.contains("mp4") && movie["mp4"].is_object()) {
            trailerUrl = movie["mp4"].value("max", movie["mp4"].value("480", std::string("")));
        }
        trailerThumbnail = movie.value("thumbnail", std::string(""));
    }

    return {
        {"steamAppId", appId},
        {"appId", appId},
        {"name", data.value("name", std::string(""))},
        {"developer", firstString("developers")},
        {"publisher", firstString("publishers")},
        {"platforms", platforms},
        {"supportedLanguages", data.value("supported_languages", std::string(""))},
        {"trailerUrl", trailerUrl},
        {"trailerThumbnail", trailerThumbnail},
        {"genres", genres},
        {"steamCategories", categories},
        {"image", data.value("header_image", std::string(""))},
        {"screenshots", screenshots},
        {"images", screenshots},
        {"description", description},
        {"releaseDate", data.contains("release_date") ? data["release_date"].value("date", std::string("")) : ""},
        {"requirements", requirements},
        {"steamUrl", "https://store.steampowered.com/app/" + appId + "/"},
        {"steamDbUrl", "https://steamdb.info/app/" + appId + "/"}
    };
}



// Shopify Admin GraphQL integration. Credentials are supplied only through host environment variables.
static std::mutex shopifyTokenMutex;
static std::string cachedShopifyToken;
static std::chrono::steady_clock::time_point shopifyTokenExpiry{};

static std::string envString(const char* name) {
    const char* value = std::getenv(name);
    return value ? std::string(value) : std::string();
}

static std::string normalizedShopDomain() {
    std::string shop = envString("SHOPIFY_SHOP");
    const std::string https = "https://";
    if (shop.rfind(https, 0) == 0) shop.erase(0, https.size());
    while (!shop.empty() && shop.back() == '/') shop.pop_back();
    if (shop.find('/') != std::string::npos || shop.find('@') != std::string::npos)
        throw std::runtime_error("SHOPIFY_SHOP must be the *.myshopify.com domain only.");
    if (shop.empty()) throw std::runtime_error("Shopify is not configured: set SHOPIFY_SHOP.");
    return shop;
}

static std::string curlPost(const std::string& url, const std::string& body,
                            const std::vector<std::string>& headerValues,
                            long& httpStatus) {
    CURL* curl = curl_easy_init();
    if (!curl) throw std::runtime_error("Could not initialize Shopify HTTPS client.");
    std::string response;
    struct curl_slist* headers = nullptr;
    for (const auto& h : headerValues) headers = curl_slist_append(headers, h.c_str());
    curl_easy_setopt(curl, CURLOPT_URL, url.c_str());
    curl_easy_setopt(curl, CURLOPT_POST, 1L);
    curl_easy_setopt(curl, CURLOPT_POSTFIELDS, body.c_str());
    curl_easy_setopt(curl, CURLOPT_POSTFIELDSIZE, static_cast<long>(body.size()));
    curl_easy_setopt(curl, CURLOPT_HTTPHEADER, headers);
    curl_easy_setopt(curl, CURLOPT_FOLLOWLOCATION, 1L);
    curl_easy_setopt(curl, CURLOPT_CONNECTTIMEOUT, 12L);
    curl_easy_setopt(curl, CURLOPT_TIMEOUT, 40L);
    curl_easy_setopt(curl, CURLOPT_USERAGENT, "ShadowMarkStore-ShopifyImporter/1.0");
    curl_easy_setopt(curl, CURLOPT_WRITEFUNCTION, curlWriteCallback);
    curl_easy_setopt(curl, CURLOPT_WRITEDATA, &response);
    const CURLcode result = curl_easy_perform(curl);
    httpStatus = 0;
    curl_easy_getinfo(curl, CURLINFO_RESPONSE_CODE, &httpStatus);
    if (headers) curl_slist_free_all(headers);
    curl_easy_cleanup(curl);
    if (result != CURLE_OK)
        throw std::runtime_error(std::string("Shopify HTTPS request failed: ") + curl_easy_strerror(result));
    return response;
}

static std::string formEscape(CURL* curl, const std::string& value) {
    char* encoded = curl_easy_escape(curl, value.c_str(), static_cast<int>(value.size()));
    if (!encoded) throw std::runtime_error("Could not encode Shopify credentials.");
    std::string result(encoded);
    curl_free(encoded);
    return result;
}

static std::string shopifyAccessToken() {
    std::lock_guard<std::mutex> lock(shopifyTokenMutex);
    const auto now = std::chrono::steady_clock::now();
    if (!cachedShopifyToken.empty() && now < shopifyTokenExpiry) return cachedShopifyToken;

    const std::string shop = normalizedShopDomain();
    const std::string clientId = envString("SHOPIFY_CLIENT_ID");
    const std::string clientSecret = envString("SHOPIFY_CLIENT_SECRET");
    if (clientId.empty() || clientSecret.empty())
        throw std::runtime_error("Shopify is not configured: set SHOPIFY_CLIENT_ID and SHOPIFY_CLIENT_SECRET.");

    CURL* encoder = curl_easy_init();
    if (!encoder) throw std::runtime_error("Could not initialize Shopify credential encoder.");
    const std::string body = "grant_type=client_credentials&client_id=" + formEscape(encoder, clientId) +
        "&client_secret=" + formEscape(encoder, clientSecret);
    curl_easy_cleanup(encoder);

    long status = 0;
    const std::string response = curlPost("https://" + shop + "/admin/oauth/access_token", body,
        {"Content-Type: application/x-www-form-urlencoded", "Accept: application/json"}, status);
    json parsed = json::parse(response, nullptr, false);
    if (status != 200 || parsed.is_discarded() || !parsed.contains("access_token")) {
        std::string reason = "Shopify token request failed (HTTP " + std::to_string(status) + ").";
        if (!parsed.is_discarded()) {
            if (parsed.contains("error_description")) reason += " " + parsed.value("error_description", std::string());
            else if (parsed.contains("error")) reason += " " + parsed.value("error", std::string());
        }
        throw std::runtime_error(reason);
    }
    cachedShopifyToken = parsed.value("access_token", std::string());
    const int expiresIn = parsed.value("expires_in", 86400);
    shopifyTokenExpiry = std::chrono::steady_clock::now() + std::chrono::seconds((std::max)(60, expiresIn - 300));
    return cachedShopifyToken;
}

static json shopifyGraphQL(const std::string& query, const json& variables) {
    const std::string shop = normalizedShopDomain();
    const std::string token = shopifyAccessToken();
    const std::string version = envString("SHOPIFY_API_VERSION").empty() ? "2026-10" : envString("SHOPIFY_API_VERSION");
    const std::string url = "https://" + shop + "/admin/api/" + version + "/graphql.json";
    const std::string payload = json{{"query", query}, {"variables", variables}}.dump();
    long status = 0;
    const std::string response = curlPost(url, payload,
        {"Content-Type: application/json", "Accept: application/json", "X-Shopify-Access-Token: " + token}, status);
    json parsed = json::parse(response, nullptr, false);
    if (status < 200 || status >= 300 || parsed.is_discarded())
        throw std::runtime_error("Shopify Admin API request failed (HTTP " + std::to_string(status) + ").");
    if (parsed.contains("errors") && parsed["errors"].is_array() && !parsed["errors"].empty()) {
        std::string message = parsed["errors"][0].value("message", "Shopify GraphQL error.");
        throw std::runtime_error(message);
    }
    return parsed;
}

static std::string htmlEscape(const std::string& value) {
    std::string out;
    for (char c : value) {
        switch (c) {
            case '&': out += "&amp;"; break;
            case '<': out += "&lt;"; break;
            case '>': out += "&gt;"; break;
            case '"': out += "&quot;"; break;
            case '\'': out += "&#39;"; break;
            case '\n': out += " "; break;
            case '\r': break;
            default: out += c; break;
        }
    }
    return out;
}

static std::string htmlToPlain(const std::string& value) {
    std::string out;
    bool inTag = false;
    for (char c : value) {
        if (c == '<') { inTag = true; out += ' '; }
        else if (c == '>') inTag = false;
        else if (!inTag) out += c;
    }
    std::string cleaned;
    bool space = false;
    for (unsigned char c : out) {
        if (std::isspace(c)) { if (!space) cleaned += ' '; space = true; }
        else { cleaned += static_cast<char>(c); space = false; }
    }
    return cleaned;
}

static json createShopifyDraftFromSteam(const std::string& rawAppId, double price, double compareAtPrice) {
    if (price < 0 || compareAtPrice < 0) throw std::runtime_error("Selling prices cannot be negative.");
    const json game = importSteamGame(rawAppId);
    const std::string appId = game.value("steamAppId", std::string());
    const std::string title = game.value("name", std::string());
    if (appId.empty() || title.empty()) throw std::runtime_error("Steam did not return a valid game title and App ID.");

    // Idempotency guard: the Steam App ID is stored as a unique product tag.
    const std::string uniqueTag = "steam-app-" + appId;
    const std::string findQuery = "query FindExisting($q: String!) { products(first: 2, query: $q) { nodes { id title status } } }";
    const json existingResponse = shopifyGraphQL(findQuery, json{{"q", "tag:" + uniqueTag}});
    const auto& existingNodes = existingResponse["data"]["products"]["nodes"];
    if (existingNodes.is_array() && !existingNodes.empty()) {
        throw std::runtime_error("This Steam App ID already exists in Shopify as '" +
            existingNodes[0].value("title", std::string("existing product")) + "'. No duplicate was created.");
    }

    std::string descriptionHtml = "<p>" + htmlEscape(game.value("description", std::string())) + "</p>";
    std::string genreText;
    if (game.contains("genres") && game["genres"].is_array()) {
        for (const auto& genre : game["genres"]) {
            if (!genre.is_string()) continue;
            if (!genreText.empty()) genreText += ", ";
            genreText += genre.get<std::string>();
        }
    }
    descriptionHtml += "<p><strong>Genres:</strong> " + htmlEscape(genreText.empty() ? "Not specified" : genreText) + "</p>";
    descriptionHtml += "<p><strong>Release date:</strong> " + htmlEscape(game.value("releaseDate", std::string("Not specified"))) + "</p>";
    descriptionHtml += "<p><strong>Developer:</strong> " + htmlEscape(game.value("developer", std::string("Not specified"))) +
        "<br><strong>Publisher:</strong> " + htmlEscape(game.value("publisher", std::string("Not specified"))) + "</p>";
    descriptionHtml += "<p><a href=\"https://store.steampowered.com/app/" + appId + "/\" target=\"_blank\" rel=\"noopener\">View on Steam</a></p>";
    if (game.contains("requirements") && game["requirements"].is_object() && game["requirements"].contains("pc")) {
        const auto& req = game["requirements"]["pc"];
        for (const char* key : {"minimum", "recommended"}) {
            if (req.contains(key) && req[key].is_string()) {
                const std::string label = key[0] == 'm' && std::string(key) == "minimum" ? "Minimum" : "Recommended";
                descriptionHtml += "<h3>" + label + " System Requirements</h3><p>" + htmlEscape(htmlToPlain(req[key].get<std::string>())) + "</p>";
            }
        }
    }

    json metafields = json::array();
    auto addTextMetafield = [&](const std::string& key, const std::string& type, const std::string& value) {
        if (!value.empty()) metafields.push_back(json{{"namespace","shadow_mark"},{"key",key},{"type",type},{"value",value}});
    };
    auto addJsonMetafield = [&](const std::string& key, const json& value) {
        if (!value.is_null() && !(value.is_array() && value.empty()) && !(value.is_object() && value.empty()))
            metafields.push_back(json{{"namespace","shadow_mark"},{"key",key},{"type","json"},{"value",value.dump()}});
    };
    addTextMetafield("steam_app_id", "single_line_text_field", appId);
    addTextMetafield("steam_url", "single_line_text_field", game.value("steamUrl",std::string()));
    addTextMetafield("steamdb_url", "single_line_text_field", game.value("steamDbUrl",std::string()));
    addTextMetafield("developer", "single_line_text_field", game.value("developer",std::string()));
    addTextMetafield("publisher", "single_line_text_field", game.value("publisher",std::string()));
    addTextMetafield("release_date", "single_line_text_field", game.value("releaseDate",std::string()));
    addTextMetafield("supported_languages_raw", "multi_line_text_field", game.value("supportedLanguages",std::string()));
    addTextMetafield("trailer_url", "single_line_text_field", game.value("trailerUrl",std::string()));
    addJsonMetafield("genres", game.value("genres",json::array()));
    addJsonMetafield("platforms", game.value("platforms",json::array()));
    addJsonMetafield("steam_categories", game.value("steamCategories",json::array()));
    addJsonMetafield("screenshots", game.value("screenshots",json::array()));
    addJsonMetafield("requirements", game.value("requirements",json::object()));

    json tags = json::array({"PC Game", "Digital Product", "Steam", uniqueTag});
    if (game.contains("genres") && game["genres"].is_array()) {
        for (const auto& genre : game["genres"]) if (genre.is_string()) tags.push_back(genre.get<std::string>());
    }

    json media = json::array();
    const std::string hero = game.value("image", std::string());
    if (hero.rfind("https://", 0) == 0)
        media.push_back(json{{"originalSource",hero},{"alt",title + " - Steam header artwork"},{"mediaContentType","IMAGE"}});
    if (game.contains("screenshots") && game["screenshots"].is_array()) {
        int count = 0;
        for (const auto& item : game["screenshots"]) {
            if (!item.is_string()) continue;
            const std::string url = item.get<std::string>();
            if (url.rfind("https://", 0) != 0 || url == hero) continue;
            media.push_back(json{{"originalSource",url},{"alt",title + " - Screenshot " + std::to_string(++count)},{"mediaContentType","IMAGE"}});
            if (count >= 4) break;
        }
    }

    const std::string createMutation = R"GQL(mutation CreateSteamDraft($product: ProductCreateInput!, $media: [CreateMediaInput!]) {
      productCreate(product: $product, media: $media) {
        product { id title handle status variants(first: 1) { nodes { id } } }
        userErrors { field message }
      }
    })GQL";
    json productInput = {
        {"title", title}, {"descriptionHtml", descriptionHtml}, {"vendor", "SHADOW MARK STORE"},
        {"productType", "PC Game"}, {"status", "DRAFT"}, {"tags", tags}, {"metafields", metafields}
    };
    const json createResponse = shopifyGraphQL(createMutation, json{{"product",productInput},{"media",media}});
    const auto& payload = createResponse["data"]["productCreate"];
    if (payload.contains("userErrors") && payload["userErrors"].is_array() && !payload["userErrors"].empty())
        throw std::runtime_error(payload["userErrors"][0].value("message", "Shopify could not create the product."));
    if (!payload.contains("product") || !payload["product"].is_object())
        throw std::runtime_error("Shopify did not return the created product.");

    const json created = payload["product"];
    const std::string productId = created.value("id", std::string());
    const auto& variants = created["variants"]["nodes"];
    if (productId.empty() || !variants.is_array() || variants.empty())
        throw std::runtime_error("Shopify created the product but did not return its default variant.");

    json variantInput = json::array({json{{"id",variants[0].value("id",std::string())},{"price",std::to_string(price)},{"inventoryItem",json{{"sku",appId}}}}});
    if (compareAtPrice > 0) variantInput[0]["compareAtPrice"] = std::to_string(compareAtPrice);
    const std::string priceMutation = R"GQL(mutation SetImportedGamePrice($productId: ID!, $variants: [ProductVariantsBulkInput!]!) {
      productVariantsBulkUpdate(productId: $productId, variants: $variants) {
        productVariants { id price compareAtPrice }
        userErrors { field message }
      }
    })GQL";
    const json priceResponse = shopifyGraphQL(priceMutation, json{{"productId",productId},{"variants",variantInput}});
    const auto& pricePayload = priceResponse["data"]["productVariantsBulkUpdate"];
    if (pricePayload.contains("userErrors") && pricePayload["userErrors"].is_array() && !pricePayload["userErrors"].empty())
        throw std::runtime_error("Product was created as Draft, but its price update failed: " + pricePayload["userErrors"][0].value("message",std::string("unknown error")));

    std::string numericId = productId;
    const size_t slash = numericId.find_last_of('/');
    if (slash != std::string::npos) numericId = numericId.substr(slash + 1);
    const std::string shop = normalizedShopDomain();
    return json{
        {"success",true},{"productId",productId},{"title",created.value("title",title)},
        {"handle",created.value("handle",std::string())},{"status",created.value("status",std::string("DRAFT"))},
        {"adminUrl","https://" + shop + "/admin/products/" + numericId},
        {"steamAppId",appId},{"price",price},{"mediaCount",media.size()}
    };
}

int main() {
    curl_global_init(CURL_GLOBAL_DEFAULT);
    httplib::Server server;

    const char* dataDir = std::getenv("DATA_DIR");
    if (dataDir && *dataDir) {
        std::error_code ec;
        std::filesystem::create_directories(dataDir, ec);
        if (ec) {
            // Some hosts run containers with a read-only root filesystem.
            // Fall back to the bundled catalog so the storefront can still start.
            std::cerr << "WARNING: DATA_DIR is unavailable (" << ec.message()
                      << "); using ./public/products.json. Catalog edits will not persist.\\n";
        } else {
            const std::filesystem::path dataFile = std::filesystem::path(dataDir) / "products.json";
            if (!std::filesystem::exists(dataFile)) {
                std::filesystem::copy_file("./public/products.json", dataFile,
                    std::filesystem::copy_options::overwrite_existing, ec);
            }
            if (ec) {
                std::cerr << "WARNING: cannot initialize DATA_DIR catalog (" << ec.message()
                          << "); using ./public/products.json. Catalog edits will not persist.\\n";
            } else {
                useDataDirectory = true;
            }
        }
    }

    // Continue order numbering across restarts when persistent storage is enabled.
    try {
        std::ifstream orderFile(ordersFilePath());
        if (orderFile) {
            json savedOrders; orderFile >> savedOrders;
            int next = 1001;
            if (savedOrders.is_array()) for (const auto& o : savedOrders) next = (std::max)(next, o.value("order", 0) + 1);
            nextOrder.store(next);
        }
    } catch (...) { std::cerr << "WARNING: could not restore order counter.\n"; }

    if (!server.set_mount_point("/", "./public")) {
        std::cerr << "ERROR: public folder not found. Run from the project folder.\n";
        return 1;
    }

    server.Get("/healthz", [](const httplib::Request&, httplib::Response& res) {
        res.set_content("ok", "text/plain; charset=utf-8");
    });


    // Customer accounts: password hashes are PBKDF2-HMAC-SHA256; sessions are HttpOnly cookies.
    server.Post("/api/account/register", [](const httplib::Request& req, httplib::Response& res) {
        try {
            json body=json::parse(req.body); std::string name=body.value("name",std::string(""));
            std::string email=lowerTrim(body.value("email",std::string(""))); std::string password=body.value("password",std::string(""));
            if(name.size()<2 || name.size()>60) return jsonError(res,400,"Name must be between 2 and 60 characters.");
            if(email.size()>254 || email.find('@')==std::string::npos || email.find('.')==std::string::npos) return jsonError(res,400,"Enter a valid email address.");
            if(password.size()<8 || password.size()>128) return jsonError(res,400,"Password must be 8 to 128 characters.");
            std::lock_guard<std::mutex> lock(accountMutex); json db=loadAccounts();
            for(const auto& u:db["users"]) if(lowerTrim(u.value("email",std::string("")))==email) return jsonError(res,409,"An account with this email already exists.");
            int id=1; for(const auto& u:db["users"]) id=(std::max)(id,u.value("id",0)+1);
            unsigned char salt[16]{}; if(!randomBytes(salt,sizeof(salt))) return jsonError(res,500,"Secure random generator unavailable.");
            std::string saltHex=hexEncode(salt,sizeof(salt));
            json user={{"id",id},{"name",name},{"email",email},{"salt",saltHex},{"passwordHash",passwordHash(password,saltHex)},{"createdAt",std::to_string(unixNow())}};
            db["users"].push_back(user); if(!saveJsonFile(accountsFilePath(),db)) return jsonError(res,500,"Could not save account.");
            std::string token=newToken(); {std::lock_guard<std::mutex> sl(sessionMutex);accountSessions[token]={unixNow()+604800,id};}
            setSessionCookie(req,res,token); res.set_content(json{{"success",true},{"user",publicUser(user)}}.dump(),"application/json; charset=utf-8");
        } catch(const std::exception& e){jsonError(res,400,e.what());}
    });
    server.Post("/api/account/login", [](const httplib::Request& req, httplib::Response& res) {
        try {
            json body=json::parse(req.body); std::string email=lowerTrim(body.value("email",std::string(""))); std::string password=body.value("password",std::string(""));
            json user; bool found=false; {std::lock_guard<std::mutex> lock(accountMutex); json db=loadAccounts();
                for(const auto& u:db["users"]) if(lowerTrim(u.value("email",std::string("")))==email){user=u;found=true;break;}}
            if(!found || passwordHash(password,user.value("salt",std::string("")))!=user.value("passwordHash",std::string(""))) return jsonError(res,401,"Email or password is incorrect.");
            std::string token=newToken(); {std::lock_guard<std::mutex> sl(sessionMutex);accountSessions[token]={unixNow()+604800,user.value("id",0)};}
            setSessionCookie(req,res,token); res.set_content(json{{"success",true},{"user",publicUser(user)}}.dump(),"application/json; charset=utf-8");
        } catch(const std::exception& e){jsonError(res,400,e.what());}
    });
    server.Get("/api/account/me", [](const httplib::Request& req, httplib::Response& res) {
        int id=sessionUserId(req); if(!id) return jsonError(res,401,"Please sign in.");
        try {std::lock_guard<std::mutex> lock(accountMutex);json db=loadAccounts();for(const auto& u:db["users"])if(u.value("id",0)==id){res.set_content(json{{"authenticated",true},{"user",publicUser(u)}}.dump(),"application/json; charset=utf-8");return;} clearSessionCookie(res);jsonError(res,401,"Account not found.");}
        catch(const std::exception& e){jsonError(res,500,e.what());}
    });
    server.Put("/api/account/profile", [](const httplib::Request& req, httplib::Response& res) {
        int id=sessionUserId(req);if(!id)return jsonError(res,401,"Please sign in.");
        try {json body=json::parse(req.body);std::string name=body.value("name",std::string(""));if(name.size()<2||name.size()>60)return jsonError(res,400,"Name must be between 2 and 60 characters.");
            std::lock_guard<std::mutex> lock(accountMutex);json db=loadAccounts();for(auto& u:db["users"])if(u.value("id",0)==id){u["name"]=name;if(!saveJsonFile(accountsFilePath(),db))return jsonError(res,500,"Could not save profile.");res.set_content(json{{"success",true},{"user",publicUser(u)}}.dump(),"application/json; charset=utf-8");return;}jsonError(res,404,"Account not found.");
        }catch(const std::exception& e){jsonError(res,400,e.what());}
    });
    server.Put("/api/account/password", [](const httplib::Request& req, httplib::Response& res) {
        int id=sessionUserId(req); if(!id) return jsonError(res,401,"Please sign in.");
        try {
            json body=json::parse(req.body); std::string current=body.value("currentPassword",std::string(""));
            std::string next=body.value("newPassword",std::string(""));
            if(next.size()<8 || next.size()>128) return jsonError(res,400,"New password must be 8 to 128 characters.");
            std::string token=cookieValue(req,"sm_session"); json updatedUser; bool changed=false;
            {
                std::lock_guard<std::mutex> lock(accountMutex); json db=loadAccounts();
                for(auto& u:db["users"]) if(u.value("id",0)==id) {
                    if(passwordHash(current,u.value("salt",std::string("")))!=u.value("passwordHash",std::string("")))
                        return jsonError(res,401,"Current password is incorrect.");
                    unsigned char salt[16]{}; if(!randomBytes(salt,sizeof(salt))) return jsonError(res,500,"Secure random generator unavailable.");
                    std::string saltHex=hexEncode(salt,sizeof(salt)); u["salt"]=saltHex; u["passwordHash"]=passwordHash(next,saltHex);
                    if(!saveJsonFile(accountsFilePath(),db)) return jsonError(res,500,"Could not update password.");
                    updatedUser=publicUser(u); changed=true; break;
                }
            }
            if(!changed) return jsonError(res,404,"Account not found.");
            std::string freshToken=newToken();
            { std::lock_guard<std::mutex> lock(sessionMutex); for(auto it=accountSessions.begin();it!=accountSessions.end();) { if(it->second.second==id) it=accountSessions.erase(it); else ++it; } accountSessions[freshToken]={unixNow()+604800,id}; }
            setSessionCookie(req,res,freshToken); res.set_content(json{{"success",true},{"user",updatedUser}}.dump(),"application/json; charset=utf-8");
        } catch(const std::exception& e){jsonError(res,400,e.what());}
    });
    server.Post("/api/account/logout", [](const httplib::Request& req, httplib::Response& res) {
        std::string token=cookieValue(req,"sm_session");{std::lock_guard<std::mutex> lock(sessionMutex);accountSessions.erase(token);}clearSessionCookie(res);res.set_content(R"({"success":true})","application/json; charset=utf-8");
    });
    server.Get("/api/account/orders", [](const httplib::Request& req, httplib::Response& res) {
        int id=sessionUserId(req);if(!id)return jsonError(res,401,"Please sign in.");
        try {std::lock_guard<std::mutex> lock(accountMutex);std::ifstream f(ordersFilePath());if(!f){res.set_content("[]","application/json; charset=utf-8");return;}json all;f>>all;if(!all.is_array())all=json::array();json mine=json::array();for(const auto& o:all)if(o.value("userId",0)==id)mine.push_back(o);res.set_content(mine.dump(2),"application/json; charset=utf-8");}
        catch(const std::exception& e){jsonError(res,500,e.what());}
    });
    server.Get(R"(/api/account/orders/([0-9]+))", [](const httplib::Request& req, httplib::Response& res) {
        int id=sessionUserId(req); if(!id) return jsonError(res,401,"Please sign in.");
        try { int requested=std::stoi(req.matches[1].str()); std::lock_guard<std::mutex> lock(accountMutex); std::ifstream f(ordersFilePath()); if(!f) return jsonError(res,404,"Order not found."); json all; f>>all; if(!all.is_array()) all=json::array(); for(const auto& o:all) if(o.value("userId",0)==id && o.value("order",-1)==requested){ res.set_content(o.dump(2),"application/json; charset=utf-8"); return; } jsonError(res,404,"Order not found."); }
        catch(const std::exception& e){jsonError(res,500,e.what());}
    });

    server.Get("/api/games", [](const httplib::Request&, httplib::Response& res) {
        try {
            res.set_content(getGames().dump(2), "application/json; charset=utf-8");
        } catch (const std::exception& e) {
            jsonError(res, 500, e.what());
        }
    });

    server.Get("/api/categories", [](const httplib::Request&, httplib::Response& res) {
        try {
            auto data = loadProducts();
            res.set_content(data["categories"].dump(2), "application/json; charset=utf-8");
        } catch (const std::exception& e) {
            jsonError(res, 500, e.what());
        }
    });

    // Live Steam Proxy Endpoints (avoids browser CORS & third-party proxy rate limits)
    server.Get(R"(/api/steam/players/([0-9]+))",
        [](const httplib::Request& req, httplib::Response& res) {
            try {
                std::string appId = req.matches[1];
                std::wstring wId(appId.begin(), appId.end());
                std::wstring path = L"/ISteamUserStats/GetNumberOfCurrentPlayers/v1/?appid=" + wId;
                std::string body = winHttpGetHttps(L"api.steampowered.com", path);
                res.set_content(body, "application/json; charset=utf-8");
            } catch (const std::exception& e) {
                jsonError(res, 502, e.what());
            }
        }
    );

    server.Get(R"(/api/steam/reviews/([0-9]+))",
        [](const httplib::Request& req, httplib::Response& res) {
            try {
                std::string appId = req.matches[1];
                std::wstring wId(appId.begin(), appId.end());
                std::wstring path = L"/appreviews/" + wId + L"?json=1&language=all&purchase_type=all&num_per_page=0";
                std::string body = winHttpGetHttps(L"store.steampowered.com", path);
                res.set_content(body, "application/json; charset=utf-8");
            } catch (const std::exception& e) {
                jsonError(res, 502, e.what());
            }
        }
    );


    server.Get(R"(/api/steam/regional-prices/([0-9]+))",
        [](const httplib::Request& req, httplib::Response& res) {
            try {
                std::string appId = req.matches[1];
                std::wstring wId(appId.begin(), appId.end());
                struct RegCfg { const char* code; const wchar_t* cc; const char* defCur; double toUsd; };
                const RegCfg cfgs[3] = {
                    {"EG", L"eg", "USD", 1.0},
                    {"IN", L"in", "INR", 1.0 / 84.5},
                    {"UA", L"ua", "UAH", 1.0 / 41.5}
                };
                json out = json::object();
                out["appId"] = appId;
                out["regions"] = json::object();
                for (const auto& cfg : cfgs) {
                    bool gotPrice = false;
                    try {
                        std::wstring path = L"/api/appdetails?appids=" + wId + L"&filters=price_overview&l=english&cc=" + cfg.cc;
                        std::string body = winHttpGetHttps(L"store.steampowered.com", path);
                        json parsed = json::parse(body);
                        if (parsed.contains(appId) && parsed[appId].value("success", false) &&
                            parsed[appId].contains("data") && parsed[appId]["data"].is_object() &&
                            parsed[appId]["data"].contains("price_overview")) {
                            const auto& po = parsed[appId]["data"]["price_overview"];
                            int finalCents = po.value("final", 0);
                            std::string cur = po.value("currency", cfg.defCur);
                            std::string formatted = po.value("final_formatted", "");
                            double rawAmount = finalCents / 100.0;
                            double usdAmount = (cur == "USD") ? rawAmount : (rawAmount * cfg.toUsd);
                            usdAmount = std::round(usdAmount * 100.0) / 100.0;
                            if (rawAmount > 0.0) {
                                out["regions"][cfg.code] = {
                                    {"currency", cur},
                                    {"localAmount", rawAmount},
                                    {"formatted", formatted.empty() ? std::to_string(rawAmount) : formatted},
                                    {"usd", usdAmount}
                                };
                                gotPrice = true;
                            }
                        }
                    } catch (...) {}

                    // Fallback: parse store page HTML if appdetails didn't include price_overview
                    if (!gotPrice) {
                        try {
                            std::wstring htmlPath = L"/app/" + wId + L"/?l=english&cc=" + cfg.cc;
                            std::string html = winHttpGetHttps(L"store.steampowered.com", htmlPath);
                            size_t pos = html.find("data-price-final=\"");
                            if (pos != std::string::npos) {
                                pos += strlen("data-price-final=\"");
                                size_t endPos = html.find('\"', pos);
                                if (endPos != std::string::npos) {
                                    long long cents = std::stoll(html.substr(pos, endPos - pos));
                                    if (cents > 0) {
                                        double rawAmount = cents / 100.0;
                                        double usdAmount = (std::string(cfg.defCur) == "USD") ? rawAmount : (rawAmount * cfg.toUsd);
                                        usdAmount = std::round(usdAmount * 100.0) / 100.0;
                                        out["regions"][cfg.code] = {
                                            {"currency", cfg.defCur},
                                            {"localAmount", rawAmount},
                                            {"formatted", std::to_string(rawAmount)},
                                            {"usd", usdAmount}
                                        };
                                    }
                                }
                            }
                        } catch (...) {}
                    }
                }
                res.set_content(out.dump(2), "application/json; charset=utf-8");
            } catch (const std::exception& e) {
                jsonError(res, 502, e.what());
            }
        }
    );

    server.Get(R"(/api/steam/appdetails/([0-9]+))",
        [](const httplib::Request& req, httplib::Response& res) {
            try {
                std::string appId = req.matches[1];
                std::wstring wId(appId.begin(), appId.end());
                std::wstring path = L"/api/appdetails?appids=" + wId + L"&l=english&cc=us";
                std::string body = winHttpGetHttps(L"store.steampowered.com", path);
                res.set_content(body, "application/json; charset=utf-8");
            } catch (const std::exception& e) {
                jsonError(res, 502, e.what());
            }
        }
    );

    server.Get(R"(/api/steam/dlcs/([0-9,]+))",
        [](const httplib::Request& req, httplib::Response& res) {
            try {
                std::string ids = req.matches[1];
                std::wstring wIds(ids.begin(), ids.end());
                std::wstring path = L"/api/appdetails?appids=" + wIds + L"&filters=basic,price_overview&l=english&cc=us";
                std::string body = winHttpGetHttps(L"store.steampowered.com", path);
                res.set_content(body, "application/json; charset=utf-8");
            } catch (const std::exception& e) {
                jsonError(res, 502, e.what());
            }
        }
    );

    // Customer support tickets: bounded public submission, admin-only inbox.
    server.Post("/api/support/tickets", [](const httplib::Request& req, httplib::Response& res) {
        if (req.body.size() > 12000) return jsonError(res, 413, "Support message is too large.");
        {
            const std::string ip = req.remote_addr.empty() ? "unknown" : req.remote_addr;
            const int64_t now = unixNow();
            std::lock_guard<std::mutex> rateLock(supportRateMutex);
            auto& hits = supportRateHits[ip];
            hits.erase(std::remove_if(hits.begin(), hits.end(), [now](int64_t t){ return now - t >= 600; }), hits.end());
            if (hits.size() >= 5) return jsonError(res, 429, "Too many support requests. Please try again later.");
            hits.push_back(now);
        }
        try {
            json input = json::parse(req.body);
            auto clean = [](std::string v) { for (char& c : v) if (static_cast<unsigned char>(c) < 32 && c != '\n' && c != '\t') c = ' '; return v; };
            std::string name=clean(input.value("name",std::string("")));
            std::string email=lowerTrim(clean(input.value("email",std::string(""))));
            std::string topic=clean(input.value("topic",std::string("")));
            std::string message=clean(input.value("message",std::string("")));
            std::string order=clean(input.value("order",std::string("")));
            if(name.empty()||name.size()>100||email.empty()||email.size()>254||email.find('@')==std::string::npos||topic.empty()||topic.size()>80||message.size()<5||message.size()>8000||order.size()>80)
                return jsonError(res,400,"Please check the required fields and message length.");
            std::lock_guard<std::mutex> lock(supportMutex);
            json tickets=loadSupportTickets();
            int id=1; for(const auto& t:tickets) id=(std::max)(id,t.value("id",0)+1);
            const auto now=std::chrono::system_clock::to_time_t(std::chrono::system_clock::now());
            std::ostringstream stamp; stamp<<std::put_time(std::gmtime(&now),"%Y-%m-%dT%H:%M:%SZ");
            tickets.push_back({{"id",id},{"name",name},{"email",email},{"order",order},{"topic",topic},{"message",message},{"status","Open"},{"createdAt",stamp.str()}});
            if(!saveJsonFile(supportTicketsFilePath(),tickets)) return jsonError(res,500,"Could not save your support request.");
            res.set_content(json{{"success",true},{"ticketId",id},{"message","Your support request was received."}}.dump(),"application/json; charset=utf-8");
        } catch(const std::exception& e) { jsonError(res,400,e.what()); }
    });
    server.Get("/api/admin/support-tickets", [](const httplib::Request& req, httplib::Response& res) {
        if(!requireAdminAuth(req,res)) return;
        try { std::lock_guard<std::mutex> lock(supportMutex); res.set_content(loadSupportTickets().dump(2),"application/json; charset=utf-8"); }
        catch(const std::exception& e) { jsonError(res,500,e.what()); }
    });
    server.Put(R"(/api/admin/support-tickets/([0-9]+)/status)", [](const httplib::Request& req, httplib::Response& res) {
        if(!requireAdminAuth(req,res)) return;
        try {
            json input=json::parse(req.body); std::string status=input.value("status",std::string(""));
            if(status!="Open"&&status!="In Progress"&&status!="Resolved") return jsonError(res,400,"Invalid support status.");
            int id=std::stoi(req.matches[1].str()); std::lock_guard<std::mutex> lock(supportMutex); json tickets=loadSupportTickets();
            for(auto& t:tickets) if(t.value("id",0)==id) { t["status"]=status; if(!saveJsonFile(supportTicketsFilePath(),tickets)) return jsonError(res,500,"Could not update support ticket."); res.set_content(R"({"success":true})","application/json; charset=utf-8"); return; }
            jsonError(res,404,"Support ticket not found.");
        } catch(const std::exception& e) { jsonError(res,400,e.what()); }
    });

    // Steam Gift Cards catalog and admin management
    server.Get("/api/gift-cards", [](const httplib::Request&, httplib::Response& res) {
        try {
            json data = loadProducts();
            if (!data.contains("giftCards") || !data["giftCards"].is_array()) data["giftCards"] = json::array();
            res.set_content(data["giftCards"].dump(2), "application/json; charset=utf-8");
        } catch (const std::exception& e) { jsonError(res, 500, e.what()); }
    });
    server.Post("/api/admin/gift-cards", [](const httplib::Request& req, httplib::Response& res) {
        if (!requireAdminAuth(req, res)) return;
        try {
            json input = json::parse(req.body);
            std::string region = input.value("region", "");
            if (region != "EG" && region != "UA" && region != "IN") return jsonError(res, 400, "Region must be EG, UA or IN.");
            std::string title = input.value("title", "Steam Wallet Gift Card");
            std::string currency = input.value("currency", "");
            if (currency.empty()) currency = region == "EG" ? "EGP" : (region == "IN" ? "INR" : "UAH");
            json denoms = input.value("denominations", json::array());
            if (!denoms.is_array() || denoms.empty()) return jsonError(res, 400, "Add at least one denomination.");
            json clean = json::array();
            for (const auto& d : denoms) {
                int value = d.value("value", 0);
                double price = d.value("priceUsd", 0.0);
                if (value <= 0 || price <= 0) return jsonError(res, 400, "Denomination and selling price must be greater than zero.");
                clean.push_back({{"value", value}, {"priceUsd", price}, {"currency", currency}});
            }
            json data = loadProducts();
            if (!data.contains("giftCards") || !data["giftCards"].is_array()) data["giftCards"] = json::array();
            int id = 1;
            for (const auto& c : data["giftCards"]) id = (std::max)(id, c.value("id", 0) + 1);
            data["giftCards"].push_back({{"id", id}, {"title", title}, {"region", region}, {"currency", currency}, {"image", input.value("image", "")}, {"denominations", clean}});
            if (!saveProducts(data)) return jsonError(res, 500, "Could not save gift cards.");
            res.set_content(json{{"success", true}, {"id", id}}.dump(), "application/json");
        } catch (const std::exception& e) { jsonError(res, 400, e.what()); }
    });
    server.Delete(R"(/api/admin/gift-cards/([0-9]+))", [](const httplib::Request& req, httplib::Response& res) {
        if (!requireAdminAuth(req, res)) return;
        try {
            int id = std::stoi(req.matches[1]);
            json data = loadProducts();
            if (!data.contains("giftCards") || !data["giftCards"].is_array()) return jsonError(res, 404, "Gift card not found.");
            auto& cards = data["giftCards"];
            auto old = cards.size();
            cards.erase(std::remove_if(cards.begin(), cards.end(), [id](const json& c) { return c.value("id", 0) == id; }), cards.end());
            if (cards.size() == old) return jsonError(res, 404, "Gift card not found.");
            if (!saveProducts(data)) return jsonError(res, 500, "Could not save gift cards.");
            res.set_content(R"({"success":true})", "application/json");
        } catch (const std::exception& e) { jsonError(res, 400, e.what()); }
    });

    // Admin: verify the supplied key without changing any data
    server.Get("/api/admin/check", [](const httplib::Request& req, httplib::Response& res) {
            if (!requireAdminAuth(req, res)) return;
        res.set_content(R"({"success":true})", "application/json");
    });

    // Admin: list all games, including hidden ones.
    server.Get("/api/admin/games", [](const httplib::Request& req, httplib::Response& res) {
        if (!requireAdminAuth(req, res)) return;
        try { res.set_content(getGames(true).dump(2), "application/json; charset=utf-8"); }
        catch (const std::exception& e) { jsonError(res, 500, e.what()); }
    });

    // Admin: toggle customer visibility.
    server.Put(R"(/api/admin/games/([0-9]+)/visibility)",
        [](const httplib::Request& req, httplib::Response& res) {
            if (!requireAdminAuth(req, res)) return;
            try {
                int id = std::stoi(req.matches[1]);
                json input = json::parse(req.body);
                if (!input.contains("hidden") || !input["hidden"].is_boolean())
                    return jsonError(res, 400, "A boolean hidden value is required.");
                json data = loadProducts();
                bool found = false;
                for (auto& game : data["products"]) {
                    if (game.value("id", 0) == id) { game["hidden"] = input["hidden"]; found = true; break; }
                }
                if (!found) return jsonError(res, 404, "Game not found.");
                if (!saveProducts(data)) return jsonError(res, 500, "Could not save products.json");
                res.set_content(R"({"success":true})", "application/json");
            } catch (const std::exception& e) { jsonError(res, 400, e.what()); }
        }
    );

    // Admin: save custom storefront order.
    server.Put("/api/admin/games/order", [](const httplib::Request& req, httplib::Response& res) {
        if (!requireAdminAuth(req, res)) return;
        try {
            json input = json::parse(req.body);
            if (!input.contains("ids") || !input["ids"].is_array())
                return jsonError(res, 400, "An ids array is required.");
            json data = loadProducts();
            std::vector<json> reordered;
            std::vector<bool> used(data["products"].size(), false);
            for (const auto& idValue : input["ids"]) {
                if (!idValue.is_number_integer()) continue;
                int id = idValue.get<int>();
                for (size_t i=0; i<data["products"].size(); ++i) {
                    if (!used[i] && data["products"][i].value("id",0)==id) {
                        reordered.push_back(data["products"][i]); used[i]=true; break;
                    }
                }
            }
            for (size_t i=0; i<data["products"].size(); ++i)
                if (!used[i]) reordered.push_back(data["products"][i]);
            data["products"] = reordered;
            if (!saveProducts(data)) return jsonError(res, 500, "Could not save products.json");
            res.set_content(R"({"success":true})", "application/json");
        } catch (const std::exception& e) { jsonError(res, 400, e.what()); }
    });

    // Admin: create a game
    server.Post("/api/admin/games", [](const httplib::Request& req, httplib::Response& res) {
            if (!requireAdminAuth(req, res)) return;
        try {
            json input = json::parse(req.body);
            json data = loadProducts();
            int id = 1;
            for (const auto& game : data["products"])
                id = (std::max)(id, game.value("id", 0) + 1);

            data["products"].push_back(normalizeGame(input, id));
            refreshCategoryList(data);
            if (!saveProducts(data)) return jsonError(res, 500, "Could not save products.json");
            res.set_content(json{{"success", true}, {"id", id}}.dump(), "application/json");
        } catch (const std::exception& e) {
            jsonError(res, 400, e.what());
        }
    });

    // Admin: update a game
    server.Put(R"(/api/admin/games/([0-9]+))",
        [](const httplib::Request& req, httplib::Response& res) {
            if (!requireAdminAuth(req, res)) return;
            try {
                int id = std::stoi(req.matches[1]);
                json input = json::parse(req.body);
                json data = loadProducts();
                bool found = false;
                for (auto& game : data["products"]) {
                    if (game.value("id", 0) == id) {
                        bool wasHidden = game.value("hidden", false);
                        game = normalizeGame(input, id);
                        game["hidden"] = wasHidden;
                        found = true;
                        break;
                    }
                }
                if (!found) return jsonError(res, 404, "Game not found.");
                refreshCategoryList(data);
                if (!saveProducts(data)) return jsonError(res, 500, "Could not save products.json");
                res.set_content(json{{"success", true}}.dump(), "application/json");
            } catch (const std::exception& e) {
                jsonError(res, 400, e.what());
            }
        }
    );

    // Admin: delete a game
    server.Delete(R"(/api/admin/games/([0-9]+))",
        [](const httplib::Request& req, httplib::Response& res) {
            if (!requireAdminAuth(req, res)) return;
            try {
                int id = std::stoi(req.matches[1]);
                json data = loadProducts();
                auto& products = data["products"];
                auto oldSize = products.size();
                products.erase(std::remove_if(products.begin(), products.end(),
                    [id](const json& game) { return game.value("id", 0) == id; }), products.end());
                if (products.size() == oldSize) return jsonError(res, 404, "Game not found.");
                refreshCategoryList(data);
                if (!saveProducts(data)) return jsonError(res, 500, "Could not save products.json");
                res.set_content(json{{"success", true}}.dump(), "application/json");
            } catch (const std::exception& e) {
                jsonError(res, 400, e.what());
            }
        }
    );



    server.Get("/api/admin/ping",
        [](const httplib::Request& req, httplib::Response& res) {
            if (!requireAdminAuth(req, res)) return;
            res.set_content(R"({"success":true})", "application/json");
        }
    );

    // Admin: import metadata from Steam Store by App ID or URL.
    server.Post("/api/admin/import-steam",
        [](const httplib::Request& req, httplib::Response& res) {
            if (!requireAdminAuth(req, res)) return;
            try {
                json input = json::parse(req.body);
                std::string appId = input.value("appId", std::string(""));
                json imported = importSteamGame(appId);
                res.set_content(imported.dump(2), "application/json; charset=utf-8");
            } catch (const std::exception& e) {
                jsonError(res, 400, e.what());
            }
        }
    );

    // Admin: verify Shopify configuration without exposing credentials or tokens.
    server.Get("/api/admin/shopify/status", [](const httplib::Request& req, httplib::Response& res) {
        if (!requireAdminAuth(req, res)) return;
        try {
            const std::string shop = normalizedShopDomain();
            const std::string token = shopifyAccessToken();
            (void)token;
            res.set_content(json{{"configured",true},{"shop",shop},{"apiVersion",envString("SHOPIFY_API_VERSION").empty()?"2026-10":envString("SHOPIFY_API_VERSION")}}.dump(), "application/json; charset=utf-8");
        } catch (const std::exception& e) {
            jsonError(res, 503, e.what());
        }
    });

    // Admin: create a Shopify Draft product directly from a Steam App ID.
    server.Post("/api/admin/shopify/create-draft", [](const httplib::Request& req, httplib::Response& res) {
        if (!requireAdminAuth(req, res)) return;
        try {
            if (req.body.size() > 20000) return jsonError(res, 413, "Request is too large.");
            const json input = json::parse(req.body);
            const std::string appId = input.value("appId", std::string());
            const double price = input.value("price", -1.0);
            const double compareAtPrice = input.value("oldPrice", 0.0);
            if (appId.empty()) return jsonError(res, 400, "Steam App ID is required.");
            if (price < 0) return jsonError(res, 400, "Enter your selling price before creating the Shopify Draft.");
            const json result = createShopifyDraftFromSteam(appId, price, compareAtPrice);
            res.set_content(result.dump(2), "application/json; charset=utf-8");
        } catch (const std::exception& e) {
            jsonError(res, 400, e.what());
        }
    });

    // Demo digital checkout only; no payment is collected.
    server.Post("/api/checkout", [](const httplib::Request& req, httplib::Response& res) {
        try {
            json games = getGames();
            double subtotal = 0.0;
            int count = 0;
            std::string promoCode;
            std::string paymentMethod = "vodafone_cash";
            std::string country = "EG";

            try {
                json bodyJson = json::parse(req.body);
                if (bodyJson.is_object()) {
                    if (bodyJson.contains("promoCode") && bodyJson["promoCode"].is_string()) {
                        promoCode = bodyJson["promoCode"].get<std::string>();
                    }
                    if (bodyJson.contains("paymentMethod") && bodyJson["paymentMethod"].is_string()) {
                        paymentMethod = bodyJson["paymentMethod"].get<std::string>();
                    }
                    if (bodyJson.contains("country") && bodyJson["country"].is_string()) {
                        country = bodyJson["country"].get<std::string>();
                        std::transform(country.begin(), country.end(), country.begin(), ::toupper);
                    }
                    if (bodyJson.contains("items") && bodyJson["items"].is_array()) {
                        for (const auto& item : bodyJson["items"]) {
                            int id = item.is_number_integer()
                                ? item.get<int>()
                                : std::stoi(item.dump());
                            const json* game = findGame(games, id);
                            if (game) {
                                double unitP = game->value("p", 0.0);
                                if (game->contains("regionalPrices") && (*game)["regionalPrices"].is_object() &&
                                    (*game)["regionalPrices"].contains(country) && (*game)["regionalPrices"][country].is_number()) {
                                    unitP = (*game)["regionalPrices"][country].get<double>();
                                }
                                subtotal += unitP;
                                ++count;
                            }
                        }
                    }
                }
            } catch (...) {
                std::stringstream ss(req.body);
                std::string part;
                while (std::getline(ss, part, ',')) {
                    try {
                        int id = std::stoi(part);
                        const json* game = findGame(games, id);
                        if (game) {
                            subtotal += game->value("p", 0.0);
                            ++count;
                        }
                    } catch (...) {}
                }
            }

            if (!count) return jsonError(res, 400, "Cart is empty");

            double discountRate = 0.0;
            std::string upperPromo = promoCode;
            std::transform(upperPromo.begin(), upperPromo.end(), upperPromo.begin(), ::toupper);
            if (upperPromo == "SHADOW10") discountRate = 0.10;
            else if (upperPromo == "VIP15") discountRate = 0.15;
            else if (upperPromo == "MARK20") discountRate = 0.20;
            else if (upperPromo == "SAVE25") discountRate = 0.25;

            double discountAmount = subtotal * discountRate;
            double finalTotal = (std::max)(0.0, subtotal - discountAmount);

            // Save every order. Signed-in customers also see it in their account history.
            const int customerId = sessionUserId(req);
            const int orderId = nextOrder++;
            { // always save the order (guests included) so it can be fulfilled manually
                json orderItems = json::array(); json billing = json::object(); std::string accountType="primary_account", savedPromo=promoCode, savedCurrency="USD";
                try {
                    json bodyJson = json::parse(req.body);
                    billing = bodyJson.value("billing", json::object());
                    accountType = bodyJson.value("accountType", accountType);
                    savedPromo = bodyJson.value("promoCode", savedPromo);
                    savedCurrency = bodyJson.value("currency", savedCurrency);
                    if (bodyJson.contains("receiptItems") && bodyJson["receiptItems"].is_array()) {
                        for (const auto& item : bodyJson["receiptItems"]) {
                            int itemId = item.value("id", 0); const json* g = findGame(games, itemId); if(!g) continue;
                            orderItems.push_back({{"id",itemId},{"name",item.value("name",g->value("n",std::string("Product")))},{"image",item.value("image",g->value("image",std::string("")))},{"appId",item.value("appId",g->value("appId",std::string("")))},{"genres",item.value("genres",g->value("genres",json::array()))},{"qty",(std::max)(1,item.value("qty",1))},{"unitUsd",item.value("unitUsd",g->value("p",0.0))},{"oldUsd",item.value("oldUsd",g->value("o",0.0))}});
                        }
                    }
                    if(orderItems.empty() && bodyJson.contains("items") && bodyJson["items"].is_array()) {
                        std::map<int,int> quantities; for(const auto& item:bodyJson["items"]) { int itemId=item.is_number_integer()?item.get<int>():std::stoi(item.dump()); quantities[itemId]++; }
                        for(const auto& q:quantities){const json* g=findGame(games,q.first);if(g)orderItems.push_back({{"id",q.first},{"name",g->value("n",std::string("Product"))},{"image",g->value("image",std::string(""))},{"appId",g->value("appId",std::string(""))},{"genres",g->value("genres",json::array())},{"qty",q.second},{"unitUsd",g->value("p",0.0)},{"oldUsd",g->value("o",0.0)}});}
                    }
                } catch (...) {}
                std::lock_guard<std::mutex> orderLock(accountMutex);
                json all = json::array(); std::ifstream in(ordersFilePath()); if(in){try{in>>all;if(!all.is_array())all=json::array();}catch(...){all=json::array();}}
                json savedOrder={{"order",orderId},{"userId",customerId},{"items",orderItems},{"count",count},{"subtotal",subtotal},{"discountAmount",discountAmount},{"total",finalTotal},{"totalEgp",finalTotal*49.5},{"currency",savedCurrency},{"country",country},{"accountType",accountType},{"paymentMethod",paymentMethod},{"promoCode",savedPromo},{"billing",billing},{"deliveryWindow","up to 4h"},{"status","Received"},{"deliveryNote",""},{"createdAt",unixNow()}};
                all.push_back(savedOrder);
                if(!saveJsonFile(ordersFilePath(),all)) std::cerr << "WARNING: account order history could not be saved.\n";
            }

            res.set_content(json{
                {"order", orderId},
                {"count", count},
                {"subtotal", subtotal},
                {"discountRate", discountRate},
                {"discountAmount", discountAmount},
                {"total", finalTotal},
                {"currency", "USD"},
                {"paymentMethod", paymentMethod},
                {"deliveryWindow", "up to 4h"},
                {"shipping", false},
                {"demo", false}
            }.dump(2), "application/json");
        } catch (const std::exception& e) {
            jsonError(res, 500, e.what());
        }
    });


    // ---- Manual fulfilment: admin can see every order and update its status / delivery note ----
    server.Get("/api/admin/orders", [](const httplib::Request& req, httplib::Response& res) {
        if (!requireAdminAuth(req, res)) return;
        try {
            std::lock_guard<std::mutex> lock(accountMutex);
            json all = json::array();
            { std::ifstream f(ordersFilePath()); if (f) { try { f >> all; if (!all.is_array()) all = json::array(); } catch (...) { all = json::array(); } } }
            json out = json::array();
            for (auto it = all.rbegin(); it != all.rend(); ++it) out.push_back(*it);
            res.set_content(out.dump(2), "application/json; charset=utf-8");
        } catch (const std::exception& e) { jsonError(res, 500, e.what()); }
    });
    server.Put(R"(/api/admin/orders/([0-9]+))", [](const httplib::Request& req, httplib::Response& res) {
        if (!requireAdminAuth(req, res)) return;
        try {
            const int target = std::stoi(req.matches[1].str());
            json body = json::parse(req.body);
            std::lock_guard<std::mutex> lock(accountMutex);
            json all = json::array();
            { std::ifstream f(ordersFilePath()); if (f) { try { f >> all; if (!all.is_array()) all = json::array(); } catch (...) { all = json::array(); } } }
            for (auto& o : all) {
                if (o.value("order", -1) != target) continue;
                if (body.contains("status") && body["status"].is_string()) {
                    const std::string st = body["status"].get<std::string>();
                    if (st != "Received" && st != "Payment confirmed" && st != "Processing" && st != "Delivered" && st != "Cancelled")
                        return jsonError(res, 400, "Unknown status.");
                    o["status"] = st;
                }
                if (body.contains("deliveryNote") && body["deliveryNote"].is_string()) {
                    std::string note = body["deliveryNote"].get<std::string>();
                    if (note.size() > 500) note.resize(500);
                    o["deliveryNote"] = note;
                }
                o["updatedAt"] = unixNow();
                if (!saveJsonFile(ordersFilePath(), all)) return jsonError(res, 500, "Could not save order.");
                res.set_content(o.dump(2), "application/json; charset=utf-8");
                return;
            }
            jsonError(res, 404, "Order not found.");
        } catch (const std::exception& e) { jsonError(res, 400, e.what()); }
    });

    const char* portEnv = std::getenv("PORT");
    const int port = (portEnv && *portEnv) ? std::stoi(portEnv) : 8080;
    const char* bindEnv = std::getenv("BIND_HOST");
    const std::string bindHost = (bindEnv && *bindEnv) ? bindEnv : "0.0.0.0";
    std::cout << "SHADOW MARK STORE listening on " << bindHost << ":" << port << "\n";
    if (!std::getenv("ADMIN_API_KEY") || !*std::getenv("ADMIN_API_KEY"))
        std::cerr << "WARNING: ADMIN_API_KEY is not set; admin routes are locked.\n";
    if (!server.listen(bindHost.c_str(), port)) {
        std::cerr << "ERROR: failed to bind server.\n";
        return 1;
    }
    return 0;
}
