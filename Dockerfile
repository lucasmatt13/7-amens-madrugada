FROM node:22-alpine

WORKDIR /app

COPY server.mjs ./
COPY package-server.json ./package.json

# Conteúdo público (sem infra)
COPY . ./public/
RUN rm -f public/Dockerfile public/nginx.conf public/server.mjs public/package-server.json \
      public/.gitignore public/serve.json \
  && rm -rf public/assets/video/_orig public/scripts public/data \
  && mkdir -p /app/data

ENV PORT=80
EXPOSE 80
CMD ["node", "server.mjs"]
