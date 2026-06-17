FROM alpine:3.19
ARG PB_VERSION=0.39.4
RUN apk add --no-cache unzip ca-certificates wget
RUN ARCH=$(uname -m | sed 's/x86_64/amd64/;s/aarch64/arm64/') && \
    wget https://github.com/pocketbase/pocketbase/releases/download/v${PB_VERSION}/pocketbase_${PB_VERSION}_linux_${ARCH}.zip \
    && unzip pocketbase_${PB_VERSION}_linux_${ARCH}.zip \
    && rm pocketbase_${PB_VERSION}_linux_${ARCH}.zip \
    && mkdir -p /pb \
    && mv pocketbase /pb/pocketbase
COPY pb_hooks/ /pb/pb_hooks/
COPY start.sh /pb/start.sh
RUN chmod +x /pb/start.sh
EXPOSE 8090
CMD ["/pb/start.sh"]
