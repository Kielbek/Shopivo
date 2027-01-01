package pl.shopivo.newsletter.internal;

import java.time.ZoneId;
import java.util.HashMap;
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
import pl.shopivo.shared.mail.MailText;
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
        MailText t = MailText.of(mail.language());
        Map<String, Object> vars = t.into(new HashMap<>());
        String name = store.name();
        vars.put("storeName", name);
        vars.putAll(branding.of(store));
        if (mail.kind() == NewsletterMail.Kind.CONFIRM) {
            vars.put("subject", t.t("newsletter.confirm.subject", "store", name));
            vars.put("heading", t.t("newsletter.confirm.heading"));
            vars.put("lines", List.of(t.t("newsletter.confirm.line1", "store", name), t.t("newsletter.confirm.line2"),
                    t.t("newsletter.confirm.line3")));
            vars.put("actionUrl", base + t.path("/newsletter") + "#t=" + mail.token());
            vars.put("actionLabel", t.t("newsletter.confirm.action"));
        } else {
            WelcomeOffer.Offer offer = offer(mail);
            String label = offer == null ? null : t.t("offer.first", "percent", offer.percent());
            vars.put("subject", offer == null ? t.t("newsletter.welcome.subject", "store", name)
                    : t.t("newsletter.welcome.subjectOffer", "store", name, "offer", label));
            vars.put("heading", t.t("newsletter.welcome.heading"));
            String unsubscribe = base + t.path("/newsletter") + "?wypisz=1#t=" + mail.token();
            if (offer == null) {
                vars.put("lines", List.of(t.t("newsletter.welcome.line", "store", name), t.t("newsletter.welcome.keep")));
                vars.put("actionUrl", unsubscribe);
                vars.put("actionLabel", t.t("newsletter.welcome.unsubscribe"));
            } else {
                vars.put("lines", List.of(t.t("newsletter.welcome.line", "store", name)));
                vars.put("preheader", t.t("newsletter.welcome.code", "code", offer.code()));
                vars.put("offerLabel", label);
                vars.put("offerCode", offer.code());
                vars.put("offerNote", t.t("offer.note", "date", t.day(offer.endsAt(), ZoneId.of(store.timezone()))));
                vars.put("actionUrl", base + t.path("/produkty"));
                vars.put("actionLabel", t.t("shop.visit"));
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
