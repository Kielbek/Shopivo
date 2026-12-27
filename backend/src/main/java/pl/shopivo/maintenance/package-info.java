/**
 * Maintenance mode of the platform: the platform team turns it on in the admin panel; while it is on, writes of
 * merchants and store customers are refused with 503 (reading, the admin API, signing in and payment operators'
 * webhooks keep working), and the panel and stores show a notice.
 */
package pl.shopivo.maintenance;
