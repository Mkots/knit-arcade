# The files of a static application, with the program that publishes them. The context is the output of its build.
FROM alpine:3.22@sha256:49340b346798875b5592e5d420241f2f9cfba5f47e62ebb1446a1b34734e898f
ARG APPLICATION
ARG COMMIT
ENV APPLICATION=$APPLICATION COMMIT=$COMMIT
LABEL org.opencontainers.image.revision=$COMMIT
COPY --from=scripts --chmod=755 publish.sh /publish.sh
COPY . /files
USER 1000:1000
CMD ["/publish.sh"]
