FROM node:20-alpine

WORKDIR /app
ENV NODE_ENV=production

# بننسخ package files الأول عشان الكاش بتاع الطبقات
COPY package*.json ./
RUN npm ci --omit=dev

COPY . .
RUN mkdir -p /app/uploads

EXPOSE 4000

# كل مرة يقوم: يطبق أي migration جديدة، يزرع الفئات والأدمن، ويشغل السيرفر
CMD ["sh", "-c", "node scripts/migrate.js && node scripts/seed.js && node src/server.js"]
