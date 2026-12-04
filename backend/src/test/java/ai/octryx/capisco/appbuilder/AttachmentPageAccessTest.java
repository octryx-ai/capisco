package ai.octryx.capisco.appbuilder;

import ai.octryx.capisco.appbuilder.controller.AppBuilderAttachmentController;
import ai.octryx.capisco.appbuilder.model.AppBuilderAttachment;
import ai.octryx.capisco.appbuilder.model.AppBuilderPagePermission.Permission;
import ai.octryx.capisco.appbuilder.repository.AppBuilderAttachmentRepository;
import ai.octryx.capisco.appbuilder.service.AppBuilderPageAccessService;
import ai.octryx.capisco.tenant.TenantContextService;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.authority.SimpleGrantedAuthority;

import java.lang.reflect.Proxy;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Attachments are read with VIEW on the page they belong to, not by anyone who knows an id or a key pair. */
class AttachmentPageAccessTest {

    private static final long SECRET_PAGE = 1L;
    private static final long OPEN_PAGE = 2L;
    private final List<AppBuilderAttachment> stored = new ArrayList<>();

    private AppBuilderAttachmentController controller(Set<Long> viewablePages) {
        AppBuilderAttachmentRepository repo = (AppBuilderAttachmentRepository) Proxy.newProxyInstance(
                getClass().getClassLoader(), new Class<?>[]{AppBuilderAttachmentRepository.class},
                (proxy, m, args) -> switch (m.getName()) {
                    case "findById" -> stored.stream().filter(a -> a.getId().equals(args[0])).findFirst();
                    case "findByEntityKeyIgnoreCaseAndEntityValueAndDeletedFalseOrderByUploadedAtDesc" ->
                            new ArrayList<>(stored);
                    case "save" -> {
                        AppBuilderAttachment a = (AppBuilderAttachment) args[0];
                        a.setId((long) stored.size() + 1);
                        stored.add(a);
                        yield a;
                    }
                    default -> throw new UnsupportedOperationException(m.getName());
                });
        TenantContextService everyTenant = new TenantContextService(null, null) {
            @Override
            public Optional<Set<Long>> visibleTenantIds() {
                return Optional.empty();
            }

            @Override
            public Long getCurrentTenantId() {
                return null;
            }
        };
        AppBuilderPageAccessService pages = new AppBuilderPageAccessService(null, null, null, null) {
            @Override
            public boolean can(Long pageId, Permission permission) {
                return permission == Permission.VIEW && viewablePages.contains(pageId);
            }
        };
        return new AppBuilderAttachmentController(repo, everyTenant, pages);
    }

    private static Authentication user(String name, String role) {
        return new UsernamePasswordAuthenticationToken(name, "n/a", List.of(new SimpleGrantedAuthority("ROLE_" + role)));
    }

    private void upload(Long pageId, String by) throws Exception {
        controller(Set.of(SECRET_PAGE, OPEN_PAGE)).upload("order", "7",
                new MockMultipartFile("file", "a.txt", "text/plain", "secret".getBytes()), pageId, user(by, "USER"));
    }

    @Test
    void aFileOnAPageWithoutViewCannotBeDownloadedById() throws Exception {
        upload(SECRET_PAGE, "owner");
        assertEquals(404, controller(Set.of(OPEN_PAGE)).download(1L, user("outsider", "USER")).getStatusCode().value());
        assertEquals(200, controller(Set.of(SECRET_PAGE)).download(1L, user("viewer", "USER")).getStatusCode().value());
    }

    @Test
    void listingAPageWithoutViewIsRefused() throws Exception {
        upload(SECRET_PAGE, "owner");
        var outsider = controller(Set.of(OPEN_PAGE));
        assertEquals(403, outsider.list("order", "7", SECRET_PAGE, user("outsider", "USER")).getStatusCode().value());
        assertEquals(List.of(), outsider.list("order", "7", OPEN_PAGE, user("outsider", "USER")).getBody(),
                "the same key pair on a viewable page does not reveal the other page's files");
        assertEquals(403, outsider.upload("order", "7", new MockMultipartFile("file", "b.txt", "text/plain",
                "x".getBytes()), SECRET_PAGE, user("outsider", "USER")).getStatusCode().value());
    }

    @Test
    void aFileWithoutPageStaysWithItsUploaderAndAdmin() throws Exception {
        upload(null, "owner");
        var anyone = controller(Set.of(SECRET_PAGE, OPEN_PAGE));
        assertEquals(List.of(), anyone.list("order", "7", null, user("colleague", "USER")).getBody());
        assertEquals(404, anyone.download(1L, user("colleague", "USER")).getStatusCode().value());
        assertEquals(1, ((List<?>) anyone.list("order", "7", null, user("owner", "USER")).getBody()).size());
        assertEquals(200, anyone.download(1L, user("root", "ADMIN")).getStatusCode().value());
        assertTrue(((Map<?, ?>) ((List<?>) anyone.list("order", "7", null, user("root", "ADMIN")).getBody()).get(0))
                .containsKey("filename"));
    }
}
