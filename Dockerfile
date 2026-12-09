FROM nginx:1.27-alpine

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY . /usr/share/nginx/html

# Remove arquivos de infra do volume público
RUN rm -f /usr/share/nginx/html/Dockerfile \
    /usr/share/nginx/html/nginx.conf \
    /usr/share/nginx/html/.gitignore \
    /usr/share/nginx/html/serve.json \
  && rm -rf /usr/share/nginx/html/assets/video/_orig \
  && find /usr/share/nginx/html -name '*.md' -delete

EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
