# Dockerfile para desplegar La Ceiba POS GRATIS en Render.com, Railway o Fly.io
FROM node:24-slim

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build

ENV PORT=3001
ENV CEIBA_DATA_DIR=/app/data
EXPOSE 3001

CMD ["npx", "tsx", "server/index.ts"]
