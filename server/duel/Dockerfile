# StarFoot Teke Tek sunucusu (Coolify: Build Pack = Dockerfile, Base Directory = /server/duel)
FROM node:22-alpine
WORKDIR /app
COPY server.mjs app.mjs ./
ENV PORT=8080 DATA_DIR=/data NODE_ENV=production
# /data kalıcı birim olarak bağlanır; bağlama türü ne olursa olsun yazılabilsin diye kök kullanıcıyla çalışır.
RUN mkdir -p /data
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s CMD wget -qO- http://127.0.0.1:8080/health || exit 1
CMD ["node", "--no-warnings", "server.mjs"]
