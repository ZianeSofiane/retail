FROM eclipse-temurin:25-jdk AS build
WORKDIR /workspace
COPY . .
ARG SERVICE
RUN ./mvnw -B -ntp -pl "${SERVICE}" -am package -DskipTests

FROM eclipse-temurin:25-jre
WORKDIR /app
ARG SERVICE
COPY --from=build /workspace/${SERVICE}/target/${SERVICE}-0.0.1-SNAPSHOT.jar app.jar
ENTRYPOINT ["java", "-jar", "app.jar"]
