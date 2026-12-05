package ai.octryx.capisco.config;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.boot.availability.ApplicationAvailability;
import org.springframework.boot.availability.AvailabilityState;
import org.springframework.boot.availability.ReadinessState;
import org.springframework.boot.availability.LivenessState;
import org.springframework.boot.availability.AvailabilityChangeEvent;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;

import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * A sign-in sent in the seconds after "Started" reached the login before the administrator existed and counted toward
 * the lockout. Until the application reports ready, API calls now get 503 and never reach security.
 */
class StartupGateTest {

    private final AtomicReference<ReadinessState> readiness = new AtomicReference<>(ReadinessState.REFUSING_TRAFFIC);

    private final ApplicationAvailability availability = new ApplicationAvailability() {
        @Override
        @SuppressWarnings("unchecked")
        public <S extends AvailabilityState> S getState(Class<S> type, S defaultState) {
            return type == ReadinessState.class ? (S) readiness.get() : defaultState;
        }
        @Override
        public <S extends AvailabilityState> S getState(Class<S> type) {
            return getState(type, null);
        }
        @Override
        public <S extends AvailabilityState> AvailabilityChangeEvent<S> getLastChangeEvent(Class<S> type) {
            return null;
        }
        @Override
        public LivenessState getLivenessState() {
            return LivenessState.CORRECT;
        }
    };

    private MockFilterChain call(StartupGate.Filter gate, MockHttpServletResponse response) throws Exception {
        MockHttpServletRequest login = new MockHttpServletRequest("POST", "/api/auth/login");
        login.setServletPath("/api/auth/login");
        MockFilterChain chain = new MockFilterChain();
        gate.doFilter(login, response, chain);
        return chain;
    }

    @Test
    @DisplayName("Before readiness a sign-in is answered 503 and goes no further; afterwards it passes")
    void refusesUntilReady() throws Exception {
        StartupGate.Filter gate = new StartupGate.Filter(availability);

        MockHttpServletResponse starting = new MockHttpServletResponse();
        assertNull(call(gate, starting).getRequest(), "the sign-in must not reach security or the lockout count");
        assertEquals(503, starting.getStatus());
        assertEquals("2", starting.getHeader("Retry-After"));
        assertTrue(starting.getContentAsString().contains("still starting"));

        readiness.set(ReadinessState.ACCEPTING_TRAFFIC);
        MockHttpServletResponse ready = new MockHttpServletResponse();
        assertNotNull(call(gate, ready).getRequest());
        assertEquals(200, ready.getStatus());
    }

    @Test
    @DisplayName("Registered for the API only, ahead of every other filter")
    void registration() {
        var registration = new StartupGate().startupGateFilter(availability);
        assertEquals(java.util.Set.of("/api/*"), java.util.Set.copyOf(registration.getUrlPatterns()));
        assertEquals(org.springframework.core.Ordered.HIGHEST_PRECEDENCE, registration.getOrder());
    }
}
