FROM node:22-alpine

WORKDIR /app

COPY server.mjs ./
COPY salmos.json ./
COPY package-server.json ./package.json
RUN npm install --omit=dev

# Conteúdo público (sem infra)
COPY . ./public/
RUN rm -f public/Dockerfile public/nginx.conf public/server.mjs public/package-server.json \
      public/.gitignore public/serve.json public/package.json \
  && rm -rf public/assets/video/_orig public/scripts public/data public/node_modules \
  && mkdir -p /app/data

ENV PORT=80
EXPOSE 80
CMD ["node", "server.mjs"]
