FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY server ./server
COPY shared ./shared
COPY public ./public
RUN mkdir -p /data/worlds && chown -R node:node /data
ENV NODE_ENV=production PORT=3000 DATA_DIR=/data WORLDS_DIR=/data/worlds
USER node
VOLUME /data
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=180s --start-interval=2s CMD wget -Y off -qO- http://127.0.0.1:3000/healthz || exit 1
CMD ["node", "server/index.js"]
