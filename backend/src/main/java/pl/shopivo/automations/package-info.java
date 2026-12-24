/**
 * Simple "when → if → then" rules of a store, without programming: when an order is placed or paid and its
 * conditions match, tag the customer, add a note to the order, e-mail the team or accept the order for processing.
 * Every run is written to the order's timeline and to the rule's history.
 */
package pl.shopivo.automations;
