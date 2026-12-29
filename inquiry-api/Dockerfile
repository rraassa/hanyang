FROM node:18-alpine
WORKDIR /app
COPY server_new.js .
RUN mkdir -p /data
ENV INQUIRIES_FILE=/data/inquiries.json
EXPOSE 8788
CMD ["node", "server_new.js"]
