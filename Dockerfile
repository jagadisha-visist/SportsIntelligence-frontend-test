# ==========================
# 1️⃣ BUILD STAGE
# ==========================
FROM node:18-alpine AS builder

WORKDIR /app

RUN apk add --no-cache libc6-compat

COPY package*.json ./

RUN npm ci --legacy-peer-deps

# Copy POC env
COPY .env.poc .env

# Copy full source
COPY . .

RUN npm run build:poc


# ==========================
# 2️⃣ RUNTIME STAGE
# ==========================
FROM nginx:alpine

COPY --from=builder /app/build /usr/share/nginx/html

# React router fix
RUN rm /etc/nginx/conf.d/default.conf
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]

