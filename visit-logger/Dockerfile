FROM node:18-alpine
WORKDIR /app
COPY server.js .
RUN mkdir -p /data
ENV VISITS_FILE=/data/visits.json
EXPOSE 8787
CMD ["node", "server.js"]
