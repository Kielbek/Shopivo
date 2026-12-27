package pl.shopivo.push.web;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import pl.shopivo.push.PushNotifications;
import pl.shopivo.shared.security.SecurityUtils;

/** The signed-in user's devices with push notifications (the panel installed as an app, or a browser tab). */
@RestController
@RequestMapping("/api/v1/account/push")
class PushController {

    record Keys(@NotBlank @Size(max = 200) String p256dh, @NotBlank @Size(max = 100) String auth) {
    }

    /** The browser's PushSubscription.toJSON(). */
    record SubscribeRequest(@NotBlank @Size(max = 1000) String endpoint, @NotNull @Valid Keys keys) {
    }

    record Subscribed(UUID id) {
    }

    private final PushNotifications push;

    PushController(PushNotifications push) {
        this.push = push;
    }

    @GetMapping("/config")
    PushNotifications.Config config() {
        SecurityUtils.requireUser();
        return push.config();
    }

    @GetMapping("/devices")
    List<PushNotifications.Device> devices() {
        return push.devices(SecurityUtils.requireUser().id());
    }

    @PostMapping("/devices")
    @ResponseStatus(HttpStatus.CREATED)
    Subscribed subscribe(@Valid @RequestBody SubscribeRequest request, HttpServletRequest http) {
        return new Subscribed(push.subscribe(SecurityUtils.requireUser().id(), request.endpoint(), request.keys().p256dh(),
                request.keys().auth(), http.getHeader("User-Agent")));
    }

    @DeleteMapping("/devices/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void remove(@PathVariable UUID id) {
        push.remove(SecurityUtils.requireUser().id(), id);
    }

    @PostMapping("/devices/{id}/test")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void test(@PathVariable UUID id) {
        push.sendTest(SecurityUtils.requireUser().id(), id);
    }
}
