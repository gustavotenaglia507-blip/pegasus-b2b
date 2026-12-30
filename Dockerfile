FROM node:26-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev
# /dados precisa ser um disco permanente, montado por quem hospeda
ENV NODE_ENV=production HOST=0.0.0.0 PORT=5100 TZ=America/Sao_Paulo PEGASUS_WEB=1 PEGASUS_PASTA=/dados
EXPOSE 5100
CMD ["node", "server/index.ts"]
