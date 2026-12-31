FROM node:22-slim
# The Prisma migration engine needs OpenSSL.
RUN apt-get update && apt-get install -y --no-install-recommends openssl && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# "prisma generate" only checks that this is set; it does not connect.
RUN DATABASE_URL=postgresql://build:build@localhost/build npx prisma generate && npm run build
ENV NODE_ENV=production
USER node
EXPOSE 4000
CMD ["sh", "-c", "npx prisma migrate deploy && exec node dist/server.js"]
