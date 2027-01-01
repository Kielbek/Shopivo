package pl.shopivo.accounts.internal;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;
import pl.shopivo.accounts.CustomerAccounts.AccountMail;
import pl.shopivo.email.EmailSender;
import pl.shopivo.email.EmailTemplates;
import pl.shopivo.shared.mail.MailText;
import pl.shopivo.shared.tenancy.TenantContext;
import pl.shopivo.stores.StoreView;
import pl.shopivo.stores.Stores;

/** Account e-mails in the name of the store, sent after commit. */
@Component
class AccountMailer {

    private final Stores stores;
    private final EmailTemplates templates;
    private final EmailSender sender;
    private final String urlTemplate;

    private final pl.shopivo.stores.StoreEmailBranding branding;

    AccountMailer(Stores stores, EmailTemplates templates, EmailSender sender,
            @Value("${shopivo.storefront-url-template:https://{host}}") String urlTemplate, pl.shopivo.stores.StoreEmailBranding branding) {
        this.branding = branding;
        this.stores = stores;
        this.templates = templates;
        this.sender = sender;
        this.urlTemplate = urlTemplate;
    }

    @Async
    @TransactionalEventListener
    void on(AccountMail mail) {
        StoreView store = TenantContext.callInTenant(mail.tenantId(), stores::current);
        String base = urlTemplate.replace("{host}", store.primaryHostname());
        MailText t = MailText.of(mail.language());
        Map<String, Object> vars = t.into(new HashMap<>());
        vars.put("storeName", store.name());
        vars.putAll(branding.of(store));
        String name = store.name();
        switch (mail.kind()) {
            case VERIFY -> {
                vars.put("subject", t.t("account.verify.subject", "store", name));
                vars.put("heading", t.t("account.verify.heading"));
                vars.put("lines", List.of(t.t("account.verify.hello", "name", mail.firstName(), "store", name),
                        t.t("account.verify.how"), t.t("account.verify.notYou")));
                vars.put("actionUrl", base + t.path("/konto/potwierdz") + "#t=" + mail.token());
                vars.put("actionLabel", t.t("account.verify.action"));
            }
            case ALREADY_REGISTERED -> {
                vars.put("subject", t.t("account.exists.subject", "store", name));
                vars.put("heading", t.t("account.exists.heading"));
                vars.put("lines", List.of(t.t("account.exists.line1"), t.t("account.exists.line2")));
                vars.put("actionUrl", base + t.path("/konto/logowanie"));
                vars.put("actionLabel", t.t("account.exists.action"));
            }
            case RESET -> {
                vars.put("subject", t.t("account.reset.subject", "store", name));
                vars.put("heading", t.t("account.reset.heading"));
                vars.put("lines", List.of(t.t("account.reset.line1"), t.t("account.reset.line2")));
                vars.put("actionUrl", base + t.path("/konto/nowe-haslo") + "#t=" + mail.token());
                vars.put("actionLabel", t.t("account.reset.action"));
            }
        }
        sender.send(templates.render("order-notice", mail.email(), vars));
    }
}
