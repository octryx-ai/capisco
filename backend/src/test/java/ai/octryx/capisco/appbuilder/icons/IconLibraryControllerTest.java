package ai.octryx.capisco.appbuilder.icons;

import org.junit.jupiter.api.Test;
import org.springframework.http.ResponseEntity;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.authentication.TestingAuthenticationToken;
import org.springframework.security.access.prepost.PreAuthorize;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import java.lang.reflect.Proxy;

import static org.junit.jupiter.api.Assertions.*;

/** Upload, replace, list and delete of library icons; reading for users, writing for administrators. */
class IconLibraryControllerTest {

    private final List<IconAsset> stored = new ArrayList<>();
    private int saves;
    /** The repository as a list: only the calls the controller makes. */
    private final IconAssetRepository repository = (IconAssetRepository) Proxy.newProxyInstance(
            getClass().getClassLoader(), new Class<?>[]{IconAssetRepository.class}, (proxy, method, args) -> switch (method.getName()) {
                case "findByIconKey" -> stored.stream().filter(i -> i.getIconKey().equals(args[0])).findFirst();
                case "findAllByOrderByIconKeyAsc" -> List.copyOf(stored);
                case "save" -> {
                    saves++;
                    IconAsset icon = (IconAsset) args[0];
                    if (icon.getId() == null) { icon.setId((long) stored.size() + 1); stored.add(icon); }
                    yield icon;
                }
                case "delete" -> { stored.remove((IconAsset) args[0]); yield null; }
                default -> throw new UnsupportedOperationException(method.getName());
            });
    private final IconLibraryController controller = new IconLibraryController(repository, null,
            Clock.fixed(Instant.parse("2026-11-03T10:00:00Z"), ZoneOffset.UTC));

    private static MockMultipartFile svg(String body) {
        return new MockMultipartFile("file", "x.svg", "image/svg+xml", body.getBytes(StandardCharsets.UTF_8));
    }

    @Test
    void anUploadIsListedAsADataUrlUnderItsNormalisedKey() throws Exception {
        ResponseEntity<?> created = controller.save("Shop-Retail", svg("<svg xmlns=\"http://www.w3.org/2000/svg\"><circle r=\"3\"/></svg>"), "Retail",
                new TestingAuthenticationToken("admin", "x"));
        assertEquals(201, created.getStatusCode().value());

        List<Map<String, Object>> list = controller.list();
        assertEquals(1, list.size());
        assertEquals("shop-retail", list.get(0).get("key"));
        assertEquals("Retail", list.get(0).get("label"));
        assertTrue(String.valueOf(list.get(0).get("dataUrl")).startsWith("data:image/svg+xml;base64,"));
        assertEquals("admin", stored.get(0).getUpdatedBy());
    }

    @Test
    void theSameKeyReplacesThePicture() throws Exception {
        controller.save("card", svg("<svg><rect/></svg>"), null, null);
        ResponseEntity<?> replaced = controller.save("card", svg("<svg><circle/></svg>"), null, null);
        assertEquals(200, replaced.getStatusCode().value());
        assertEquals(1, stored.size());
        assertTrue(new String(stored.get(0).getBytes(), StandardCharsets.UTF_8).contains("circle"));
    }

    @Test
    void aBadKeyOrDoctypeIsRefusedAndActiveSvgContentIsNeverStored() throws Exception {
        assertEquals(400, controller.save("../card", svg("<svg/>"), null, null).getStatusCode().value());
        assertEquals(400, controller.save("card", svg("<!DOCTYPE svg [<!ENTITY x \"y\">]><svg>&x;</svg>"), null, null)
                .getStatusCode().value());
        assertEquals(0, saves);
        assertEquals(201, controller.save("card", svg("<svg onload=\"x()\"><script>x()</script><rect/></svg>"), null, null)
                .getStatusCode().value());
        String kept = new String(stored.get(0).getBytes(), StandardCharsets.UTF_8);
        assertTrue(kept.contains("<rect") && !kept.contains("onload") && !kept.contains("script"), kept);
    }

    @Test
    void deleteRemovesTheIconAndAnUnknownKeyIsNotFound() throws Exception {
        controller.save("card", svg("<svg><rect/></svg>"), null, null);
        assertEquals(204, controller.delete("card").getStatusCode().value());
        assertEquals(404, controller.delete("card").getStatusCode().value());
        assertTrue(controller.list().isEmpty());
    }

    @Test
    void readingIsForUsersWritingForAdministrators() throws Exception {
        assertEquals("hasAnyRole('USER','ADMIN')", IconLibraryController.class.getMethod("list").getAnnotation(PreAuthorize.class).value());
        assertEquals("hasRole('ADMIN')", IconLibraryController.class.getMethod("save", String.class,
                org.springframework.web.multipart.MultipartFile.class, String.class, org.springframework.security.core.Authentication.class)
                .getAnnotation(PreAuthorize.class).value());
        assertEquals("hasRole('ADMIN')", IconLibraryController.class.getMethod("delete", String.class).getAnnotation(PreAuthorize.class).value());
    }
}
