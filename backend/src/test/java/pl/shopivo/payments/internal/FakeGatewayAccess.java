package pl.shopivo.payments.internal;

/** Test access to the simulated operator's signature (the gateway class itself is package-private). */
public final class FakeGatewayAccess {

    private FakeGatewayAccess() {
    }

    public static String sign(String body, String secret) {
        return FakeGateway.sign(body, secret);
    }

    /** The customer paid at the simulated operator, but its notification never reached us. */
    public static void payAtOperator(String externalId, long amountMinor) {
        FakeGateway.PAID_AT_OPERATOR.put(externalId, new long[] {amountMinor});
    }
}
