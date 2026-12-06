FROM node:20-alpine
WORKDIR /app
COPY relay.js .
USER node
ENV HOST=0.0.0.0 PORT=8787 TRUST_PROXY=1
EXPOSE 8787
CMD ["node", "relay.js"]
