# Midnight BOT image. Build context = repository root (the folder that contains package.json, src/ and prisma/).
FROM node:22-slim
RUN apt-get update -y && apt-get install -y openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app

# Dependencies first (better layer caching)
COPY package.json package-lock.json* ./
RUN npm install

# Copy the whole repository, then fail with a clear message if the expected folders did not arrive.
COPY . .
RUN if [ ! -f src/index.ts ] || [ ! -f prisma/schema.prisma ] || [ ! -f tsconfig.json ]; then \
      echo "ERROR: build context is missing src/, prisma/ or tsconfig.json. The context must be the repository ROOT and the repo must contain the src/ folder."; \
      echo "Files at context root:"; ls -la; exit 1; \
    fi && rm -rf dashboard

RUN npm run build
ENV NODE_ENV=production
EXPOSE 8080
CMD ["npm", "start"]
