FROM node:22-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# Both addresses are fixed when the app is built.
ARG BACKEND_URL=http://backend:4000
ENV BACKEND_URL=$BACKEND_URL NEXT_PUBLIC_API_URL=/api/v1 NEXT_TELEMETRY_DISABLED=1
RUN npm run build
ENV NODE_ENV=production SESSION_COOKIE_NAME=ws_session
# Next.js writes to its cache while running.
RUN chown -R node:node .next
USER node
EXPOSE 3000
CMD ["npm", "run", "start"]
