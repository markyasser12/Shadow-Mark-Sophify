FROM debian:bookworm-slim AS build
RUN apt-get update && apt-get install -y --no-install-recommends g++ make ca-certificates libcurl4-openssl-dev libssl-dev && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY httplib.h json.hpp server.cpp ./
RUN g++ -O2 -std=c++17 -pthread server.cpp -o shadow-mark-server -lcurl -lcrypto

FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates libcurl4 libssl3 && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=build /app/shadow-mark-server ./shadow-mark-server
COPY public ./public
ENV BIND_HOST=0.0.0.0
ENV DATA_DIR=/data
EXPOSE 8080
CMD ["./shadow-mark-server"]
