FROM node:22-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build
ENV NODE_ENV=production DB_FILE=/data/courtline.db
VOLUME /data
EXPOSE 3000
CMD ["npm", "start"]
