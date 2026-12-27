package pl.shopivo.stores;

/**
 * Who sells in the store. Decides which seller data are required and how the legal documents name the seller.
 * <ul>
 *     <li>{@code PRIVATE} — a private person selling without a registered business (in Poland: działalność
 *     nierejestrowana); name and address, no NIP.</li>
 *     <li>{@code BUSINESS_PL} — a business registered in Poland; company name, NIP, Polish address.</li>
 *     <li>{@code BUSINESS_FOREIGN} — a business registered in another country; company name, its tax / VAT number,
 *     address in that country.</li>
 * </ul>
 */
public enum SellerType {
    PRIVATE, BUSINESS_PL, BUSINESS_FOREIGN
}
