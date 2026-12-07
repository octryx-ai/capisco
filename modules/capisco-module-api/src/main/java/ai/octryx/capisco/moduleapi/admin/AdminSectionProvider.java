package ai.octryx.capisco.moduleapi.admin;

import ai.octryx.capisco.moduleapi.messaging.MessagingHost;

import java.util.List;

/**
 * Entry point of a module that adds screens to the host's settings pages, named in
 * {@code META-INF/services/ai.octryx.capisco.moduleapi.admin.AdminSectionProvider}. Asked once; invalid or taken ids
 * are logged and left out.
 */
public interface AdminSectionProvider {

    List<AdminSection> sections(MessagingHost host);
}
