# The scheduled jobs. The context is the output of their build, which is one file.
FROM rustfs/rc:v0.1.40@sha256:2efea3a709947d58b6d501aa62272dad09970de8225664875e7b3f733d558f43 AS storage

FROM node:26.15.1-alpine@sha256:5f34ae846dc28d3666d2929d94301a3cf79ca946c36f467525ee869dfb171e33 AS node

# Has the programs for a dump in the version of the server, and the server for an isolated restoration.
FROM postgres:18.7-alpine@sha256:8b91ad9fee480dd9c050dd82285299bd6922db2a7cf19afb00fdb936ec561ce5
ARG COMMIT
ENV NODE_ENV=production RELEASE=$COMMIT HOME=/work TMPDIR=/work
LABEL org.opencontainers.image.revision=$COMMIT
COPY --from=storage /usr/bin/rc /usr/local/bin/
COPY --from=node /usr/local/bin/node /usr/local/bin/
COPY --from=node /usr/lib/libatomic.so.1 /usr/lib/libgcc_s.so.1 /usr/lib/libstdc++.so.6 /usr/lib/
# The user of the error tracking, because both write into its volume. PostgreSQL needs its name.
RUN echo 'jobs:x:65532:65532::/work:/sbin/nologin' >> /etc/passwd && install -d -o 65532 -g 65532 /work
COPY main.mjs /app/
USER 65532:65532
WORKDIR /work
ENTRYPOINT []
CMD ["node", "/app/main.mjs", "schedule"]
