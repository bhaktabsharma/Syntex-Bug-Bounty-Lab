FROM node:20-alpine

WORKDIR /app

# Install production dependencies from lockfile
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Copy application source
COPY . .

# Prepare writable uploads directory owned by non-root node user
RUN mkdir -p /app/public/uploads && chown -R node:node /app/public/uploads

ENV NODE_ENV=production
ENV SYNTEX_IN_CONTAINER=1
ENV BIND_HOST=0.0.0.0

USER node

EXPOSE 3000

CMD ["node", "scripts/entrypoint.js"]
