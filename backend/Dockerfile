FROM node:24-alpine
WORKDIR /app/backend
COPY backend/package*.json ./
RUN npm ci --omit=dev
COPY backend/src ./src
COPY database /app/database
COPY docs/openapi.json /app/docs/openapi.json
USER node
CMD ["npm","start"]
