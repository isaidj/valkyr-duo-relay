FROM node:22-alpine
WORKDIR /app
COPY package.json server.mjs ./
COPY src ./src
COPY public ./public
EXPOSE 47820
ENV PORT=47820
CMD ["node", "server.mjs"]
