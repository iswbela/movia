# Frontend do Movia para o ambiente local (docker compose): ng serve com o proxy de /api para o backend.
FROM node:24
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
EXPOSE 4200
CMD ["npx", "ng", "serve", "--host", "0.0.0.0", "--proxy-config", "proxy.docker.json"]
