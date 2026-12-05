FROM node:24-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
ENV API_URL=http://api:4310
RUN npm run build
FROM node:24-alpine
WORKDIR /app
COPY --from=build /app /app
ENV NEXT_TELEMETRY_DISABLED=1
USER node
CMD ["npm","start","--","-H","0.0.0.0"]
