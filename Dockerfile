
FROM node:22-alpine

WORKDIR /app

COPY package*.json ./

RUN npm ci --omit=dev

COPY . .

EXPOSE 3000

# Run node directly so Render's stop signal (SIGTERM) reaches the app, not npm.
CMD ["node", "index.js"]
