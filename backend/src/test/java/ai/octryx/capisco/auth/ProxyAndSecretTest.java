package ai.octryx.capisco.auth;

import ai.octryx.capisco.auth.data.OAuthProvider;
import ai.octryx.capisco.auth.data.OAuthProviderRepository;
import ai.octryx.capisco.auth.service.OAuthProviderService;
import ai.octryx.capisco.util.EncryptDecryptConverter;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.persistence.Convert;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.test.util.ReflectionTestUtils;

import java.io.InputStream;
import java.lang.reflect.Proxy;
import java.util.HashMap;
import java.util.Map;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;

/** Spoofed client addresses behind the proxy, and the OAuth client secret at rest and on the wire. */
class ProxyAndSecretTest {

    @Test
    @DisplayName("A client-sent X-Forwarded-For does not choose the audited / rate-limited address")
    void forwardedForIsNotTrustedByTheApplication() {
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.setRemoteAddr("203.0.113.9");
        request.addHeader("X-Forwarded-For", "10.9.9.9");
        request.addHeader("Proxy-Client-IP", "10.8.8.8");
        assertEquals("203.0.113.9", ClientIp.of(request));
    }

    @Test
    @DisplayName("Forwarded headers are resolved by Tomcat from trusted proxies only (native strategy)")
    void forwardHeadersStrategy() throws Exception {
        try (InputStream in = getClass().getResourceAsStream("/application.yml")) {
            String yml = new String(in.readAllBytes());
            assertTrue(yml.contains("forward-headers-strategy: native"), "server.forward-headers-strategy must be native");
            assertFalse(yml.contains("JWT_EXPIRATION_MS:604800000"), "the 7-day token default is gone");
        }
    }

    @Test
    @DisplayName("The client secret is encrypted at rest and never serialised to a browser")
    void clientSecret() throws Exception {
        Convert convert = OAuthProvider.class.getDeclaredField("clientSecret").getAnnotation(Convert.class);
        assertNotNull(convert);
        assertEquals(EncryptDecryptConverter.class, convert.converter());

        OAuthProvider p = new OAuthProvider();
        p.setName("IdP");
        p.setClientSecret("s3cr3t-value");
        String json = new ObjectMapper().writeValueAsString(p);
        assertFalse(json.contains("s3cr3t-value"));
        assertTrue(json.contains("\"clientSecretSet\":true"));
        assertFalse(json.contains("verifySignature"), "signature verification has no switch");

        OAuthProvider read = new ObjectMapper().readValue("{\"name\":\"x\",\"clientSecret\":\"new\"}", OAuthProvider.class);
        assertEquals("new", read.getClientSecret(), "the form can still set it");
    }

    @Test
    @DisplayName("Saving the form without a secret keeps the stored one")
    void blankSecretKeepsStored() {
        Map<Long, OAuthProvider> rows = new HashMap<>();
        OAuthProviderRepository repo = (OAuthProviderRepository) Proxy.newProxyInstance(getClass().getClassLoader(),
                new Class<?>[]{OAuthProviderRepository.class}, (proxy, m, a) -> switch (m.getName()) {
                    case "findById" -> Optional.ofNullable(rows.get((Long) a[0]));
                    case "save" -> { OAuthProvider x = (OAuthProvider) a[0]; rows.put(x.getId(), x); yield x; }
                    case "hashCode" -> 1;
                    case "equals" -> proxy == a[0];
                    default -> throw new UnsupportedOperationException(m.getName());
                });
        OAuthProvider stored = new OAuthProvider();
        ReflectionTestUtils.setField(stored, "id", 4L);
        stored.setClientSecret("kept");
        rows.put(4L, stored);
        OAuthProvider edited = new OAuthProvider();
        ReflectionTestUtils.setField(edited, "id", 4L);
        new OAuthProviderService(repo).save(edited);
        assertEquals("kept", rows.get(4L).getClientSecret());
    }

    @Test
    @DisplayName("No GitHub preset: a provider without ID token cannot be verified")
    void noGithubPreset() {
        for (OAuthProviderService.ProviderType t : OAuthProviderService.ProviderType.values()) {
            assertNotEquals("GITHUB", t.name());
        }
    }
}
