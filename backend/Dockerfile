# Imagen del API de BikeGo para Render. El frontend se publica aparte (Vercel).
FROM maven:3.9-eclipse-temurin-17 AS build
WORKDIR /app
COPY pom.xml .
RUN mvn -q -B dependency:go-offline
COPY src ./src
RUN mvn -q -B -DskipTests package && cp target/bikego-backend-*.jar app.jar

FROM eclipse-temurin:17-jre
WORKDIR /app
COPY --from=build /app/app.jar app.jar
RUN useradd --system --create-home bikego && mkdir -p data && chown bikego data
USER bikego
# Render asigna el puerto en PORT; la consola H2 queda desactivada fuera de desarrollo.
ENV BIKEGO_BIND_ADDRESS=0.0.0.0 \
    JAVA_TOOL_OPTIONS="-XX:MaxRAMPercentage=75 -XX:+UseSerialGC"
EXPOSE 10000
CMD ["sh", "-c", "exec java -jar app.jar --server.port=${PORT:-10000} --spring.h2.console.enabled=false"]
