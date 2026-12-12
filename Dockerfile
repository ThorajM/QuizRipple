FROM node:22-alpine AS backend
WORKDIR /app/backend
COPY backend/package*.json ./
RUN npm ci --omit=dev
COPY backend/. .
EXPOSE 5000
CMD ["node", "server.js"]
