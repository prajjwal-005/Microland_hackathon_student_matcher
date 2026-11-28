FROM node:22-slim
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY prisma ./prisma
RUN npx prisma generate
COPY src ./src
ENV PORT=5000
ENV DATABASE_URL="file:./dev.db"
EXPOSE 5000
CMD ["sh", "-c", "npm run start:deploy"]
