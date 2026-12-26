# The backend image, plus the settings for Cloudflare.
# Build the base first: docker build -t dealflow-backend:cloudflare ../backend
FROM dealflow-backend:cloudflare

ENV SERVER_PORT=8081 \
    SPRING_DATASOURCE_HIKARI_MAXIMUM_POOL_SIZE=3 \
    SPRING_DATASOURCE_HIKARI_MINIMUM_IDLE=1 \
    JDK_JAVA_OPTIONS="-XX:MaxRAMPercentage=60 -XX:+UseSerialGC -XX:TieredStopAtLevel=1 -Dspring.jpa.properties.hibernate.default_schema=dealflow"
