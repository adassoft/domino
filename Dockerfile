FROM node:22-alpine

WORKDIR /app

COPY package.json ./
COPY server.mjs index.html styles.css manifest.webmanifest sw.js ./
COPY js ./js
COPY icons ./icons

ENV PORT=3000
EXPOSE 3000

CMD ["node", "server.mjs"]
