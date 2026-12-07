# Imagem simples e confiável: Node 22 (já traz o banco SQLite embutido) e nenhuma dependência para instalar.
FROM node:22-slim

WORKDIR /app
COPY package.json server.js ./
COPY lib ./lib
COPY public ./public
COPY scripts ./scripts

ENV NODE_ENV=production
# Os dados (banco + fotos) ficam em /data. Na hospedagem, monte um VOLUME PERSISTENTE nesse caminho.
ENV DATA_DIR=/data
RUN mkdir -p /data && chown -R node:node /data /app
USER node

EXPOSE 3000
CMD ["node", "--disable-warning=ExperimentalWarning", "server.js"]
