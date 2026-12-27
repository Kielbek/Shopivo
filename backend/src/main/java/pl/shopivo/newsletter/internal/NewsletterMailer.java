package pl.shopivo.newsletter.internal;

import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.HashMap;
import java.util.Locale;
import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;
import pl.shopivo.email.EmailSender;
import pl.shopivo.email.EmailTemplates;
import pl.shopivo.newsletter.Newsletter.NewsletterMail;
import pl.shopivo.newsletter.WelcomeOffer;
import pl.shopivo.shared.tenancy.TenantContext;
import pl.shopivo.stores.StoreView;
import pl.shopivo.stores.Stores;

/**
 * Newsletter e-mails in the name of the store: confirmation link, then a welcome with a one-click unsubscribe link and,
 * when the store offers one, a personal code for the first purchase.
 */
@Component
class NewsletterMailer {

    private static final Logger log = LoggerFactory.getLogger(NewsletterMailer.class);
    private static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("d MMMM yyyy", Locale.forLanguageTag("pl-PL"));

    private final Stores stores;
    private final ObjectProvider<WelcomeOffer> offers;
    private final EmailTemplates templates;
    private final EmailSender sender;
    private final String urlTemplate;

    private final pl.shopivo.stores.StoreEmailBranding branding;

    NewsletterMailer(Stores stores, ObjectProvider<WelcomeOffer> offers, EmailTemplates templates, EmailSender sender,
            @Value("${shopivo.storefront-url-template:https://{host}}") String urlTemplate, pl.shopivo.stores.StoreEmailBranding branding) {
        this.branding = branding;
        this.stores = stores;
        this.offers = offers;
        this.templates = templates;
        this.sender = sender;
        this.urlTemplate = urlTemplate;
    }

    @Async
    @TransactionalEventListener
    void on(NewsletterMail mail) {
        StoreView store = TenantContext.callInTenant(mail.tenantId(), stores::current);
        String base = urlTemplate.replace("{host}", store.primaryHostname());
        Map<String, Object> vars = new HashMap<>();
        vars.put("storeName", store.name());
        vars.putAll(branding.of(store));
        if (mail.kind() == NewsletterMail.Kind.CONFIRM) {
            vars.put("subject", "Potwierdź zapis na newsletter sklepu " + store.name());
            vars.put("heading", "Potwierdź zapis na newsletter");
            vars.put("lines", List.of("Ktoś (prawdopodobnie Ty) zapisał ten adres na newsletter sklepu " + store.name() + ".",
                    "Kliknij przycisk, aby potwierdzić. Link jest ważny 7 dni.",
                    "Jeśli to nie Ty — zignoruj tę wiadomość. Bez potwierdzenia nie wyślemy Ci żadnych informacji handlowych."));
            vars.put("actionUrl", base + "/newsletter#t=" + mail.token());
            vars.put("actionLabel", "Potwierdzam zapis");
        } else {
            WelcomeOffer.Offer offer = offer(mail);
            vars.put("subject", offer == null ? "Zapisano na newsletter sklepu " + store.name()
                    : "Witamy w sklepie " + store.name() + " — " + offer.label());
            vars.put("heading", "Dziękujemy za zapis!");
            vars.put("lines", List.of("Od teraz będziesz otrzymywać nowości i promocje sklepu " + store.name() + "."));
            String unsubscribe = base + "/newsletter?wypisz=1#t=" + mail.token();
            if (offer == null) {
                vars.put("lines", List.of("Od teraz będziesz otrzymywać nowości i promocje sklepu " + store.name() + ".",
                        "Możesz wypisać się w każdej chwili jednym kliknięciem — zachowaj tę wiadomość."));
                vars.put("actionUrl", unsubscribe);
                vars.put("actionLabel", "Wypisz się z newslettera");
            } else {
                vars.put("preheader", "Twój kod: " + offer.code());
                vars.put("offerLabel", offer.label());
                vars.put("offerCode", offer.code());
                vars.put("offerNote", "Wpisz kod w koszyku. Działa raz, tylko z tym adresem e-mail, do "
                        + DAY.format(offer.endsAt().atZone(ZoneId.of(store.timezone()))) + ".");
                vars.put("actionUrl", base + "/produkty");
                vars.put("actionLabel", "Przejdź do sklepu");
                vars.put("unsubscribeUrl", unsubscribe);
            }
        }
        sender.send(templates.render("order-notice", mail.email(), vars));
    }

    /** The store's welcome code for this address; a failure leaves the welcome without one rather than unsent. */
    private WelcomeOffer.Offer offer(NewsletterMail mail) {
        WelcomeOffer source = offers.getIfAvailable();
        if (source == null) return null;
        try {
            return TenantContext.callInTenant(mail.tenantId(), () -> source.issue(mail.email())).orElse(null);
        } catch (RuntimeException e) {
            log.warn("Welcome code for tenant {} failed: {}", mail.tenantId(), e.getClass().getSimpleName());
            return null;
        }
    }
}
