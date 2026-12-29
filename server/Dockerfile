FROM node:22-alpine
WORKDIR /app
COPY index.html style.css config.js embed.js ./
COPY src src
COPY fonts fonts
COPY docs docs
COPY server server
RUN mkdir /data && chown node /data
ENV DATA=/data PORT=8080
USER node
VOLUME /data
EXPOSE 8080
CMD ["node","server/server.js"]
