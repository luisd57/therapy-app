FROM php:8.5.12-fpm

# Install system dependencies (same as php service, so no opcache: PHP 8.5 builds it in)
RUN apt-get update && apt-get install -y \
    git \
    curl \
    libpq-dev \
    libzip-dev \
    libicu-dev \
    unzip \
    cron \
    && docker-php-ext-configure intl \
    && docker-php-ext-install \
        pdo \
        pdo_pgsql \
        zip \
        intl \
    && pecl install redis \
    && docker-php-ext-enable redis \
    && apt-get clean \
    && rm -rf /var/lib/apt/lists/*

# Install Composer
COPY --from=composer:latest /usr/bin/composer /usr/bin/composer

# Set working directory
WORKDIR /var/www/html

# Create non-root user (same as php service)
RUN useradd -ms /bin/bash symfony \
    && chown -R symfony:symfony /var/www/html

# Install crontab for symfony user. Strip CR first: .gitattributes keeps it LF, but a checkout
# made before that rule can still be CRLF (see "Line endings" in .claude/rules/dev-gotchas.md).
COPY docker/cron/crontab /tmp/crontab
RUN sed -i 's/\r$//' /tmp/crontab \
    && crontab -u symfony /tmp/crontab \
    && rm /tmp/crontab

# Cron must run as root to manage user crontabs
CMD ["cron", "-f"]
