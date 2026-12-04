let games = [];
let cart = [];
let discountPercent = 0;

const PROMOS = {
  SHADOW10: 10,
  VIP15: 15,
  MARK20: 20
};

const gamesGrid = document.getElementById('gamesGrid');
const searchInput = document.getElementById('searchInput');
const platformFilter = document.getElementById('platformFilter');
const cartDrawer = document.getElementById('cartDrawer');
const cartOverlay = document.getElementById('cartOverlay');
const cartItemsEl = document.getElementById('cartItems');
const cartCountEl = document.getElementById('cartCount');
const checkRegion = document.getElementById('checkRegion');
const checkTerms = document.getElementById('checkTerms');
const checkoutBtn = document.getElementById('checkoutBtn');

async function loadGames() {
  try {
    const res = await fetch('games.json');
    games = await res.json();
  } catch (e) {
    games = [
      { id: 1, title: "Grand Theft Auto V", platform: "Steam", basePrice: 450 },
      { id: 2, title: "Forza Horizon 5", platform: "Xbox", basePrice: 650 }
    ];
  }
  renderGames();
}

function renderGames() {
  const query = searchInput.value.toLowerCase();
  const platform = platformFilter.value;

  const filtered = games.filter(g => {
    const matchName = g.title.toLowerCase().includes(query);
    const matchPlat = platform === 'all' || g.platform === platform;
    return matchName && matchPlat;
  });

  gamesGrid.innerHTML = filtered.map(game => `
    <div class="game-card">
      <div>
        <span class="game-badge">${game.platform}</span>
        <h3>${game.title}</h3>
        <div class="options-row">
          <select id="region-${game.id}">
            <option value="Global">Global</option>
            <option value="Ukraine">Ukraine</option>
            <option value="India">India</option>
          </select>
          <select id="type-${game.id}">
            <option value="Key">مفتاح تفعيل (Key)</option>
            <option value="Account">حساب كامل (Account)</option>
          </select>
        </div>
      </div>
      <div class="card-footer">
        <span class="price">${game.basePrice} ج.م</span>
        <button class="add-btn" onclick="addToCart(${game.id})">أضف للسلة</button>
      </div>
    </div>
  `).join('');
}

window.addToCart = function(id) {
  const game = games.find(g => g.id === id);
  const region = document.getElementById(`region-${id}`).value;
  const type = document.getElementById(`type-${id}`).value;
  const price = type === 'Account' ? Math.round(game.basePrice * 0.85) : game.basePrice;

  cart.push({ uid: Date.now() + Math.random(), title: game.title, region, type, price });
  updateCartUI();
  openCart();
};

window.removeFromCart = function(uid) {
  cart = cart.filter(item => item.uid !== uid);
  updateCartUI();
};

function updateCartUI() {
  cartCountEl.textContent = cart.length;

  if (cart.length === 0) {
    cartItemsEl.innerHTML = '<p style="color:#9ca3af;text-align:center;">السلة فارغة حالياً.</p>';
  } else {
    cartItemsEl.innerHTML = cart.map(item => `
      <div class="cart-item">
        <div>
          <strong>${item.title}</strong>
          <small>${item.region} | ${item.type} — ${item.price} ج.م</small>
        </div>
        <button class="remove-btn" onclick="removeFromCart(${item.uid})">حذف</button>
      </div>
    `).join('');
  }

  const subtotal = cart.reduce((sum, item) => sum + item.price, 0);
  const discount = Math.round(subtotal * (discountPercent / 100));
  const total = subtotal - discount;

  document.getElementById('subtotalPrice').textContent = `${subtotal} ج.م`;
  document.getElementById('discountAmount').textContent = `${discount} ج.م`;
  document.getElementById('totalPrice').textContent = `${total} ج.م`;

  validateCheckout();
}

function validateCheckout() {
  checkoutBtn.disabled = !(cart.length > 0 && checkRegion.checked && checkTerms.checked);
}

document.getElementById('applyPromoBtn').addEventListener('click', () => {
  const code = document.getElementById('promoInput').value.trim().toUpperCase();
  const msg = document.getElementById('promoMsg');
  if (PROMOS[code]) {
    discountPercent = PROMOS[code];
    msg.textContent = `تم تطبيق خصم ${discountPercent}% بنجاح!`;
  } else {
    discountPercent = 0;
    msg.textContent = 'كود الخصم غير صحيح.';
  }
  updateCartUI();
});

function openCart() {
  cartDrawer.classList.add('open');
  cartOverlay.classList.add('open');
}
function closeCart() {
  cartDrawer.classList.remove('open');
  cartOverlay.classList.remove('open');
}

document.getElementById('cartBtn').addEventListener('click', openCart);
document.getElementById('closeCart').addEventListener('click', closeCart);
cartOverlay.addEventListener('click', closeCart);
searchInput.addEventListener('input', renderGames);
platformFilter.addEventListener('change', renderGames);
checkRegion.addEventListener('change', validateCheckout);
checkTerms.addEventListener('change', validateCheckout);

checkoutBtn.addEventListener('click', () => {
  alert('تم استلام طلبك بنجاح! جاري تحويلك لإتمام الدفع.');
  cart = [];
  discountPercent = 0;
  checkRegion.checked = false;
  checkTerms.checked = false;
  updateCartUI();
  closeCart();
});

loadGames();
