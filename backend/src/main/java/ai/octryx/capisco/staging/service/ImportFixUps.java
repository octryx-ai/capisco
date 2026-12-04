package ai.octryx.capisco.staging.service;

import java.util.*;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import static ai.octryx.capisco.staging.service.StagingImportDecoding.*;
import static ai.octryx.capisco.staging.service.ImportKinds.*;

/** Second pass of an import: references and page routes whose target arrived later. */
final class ImportFixUps {

    private final PlatformTransactionManager transactions;
    private final ImportDb db;
    private final ImportRun run;

    ImportFixUps(ImportDb db, ImportRun run, PlatformTransactionManager transactions) {
        this.db = db;
        this.run = run;
        this.transactions = transactions;
    }

    /** References that had nobody to point to on the first pass. */
    /**
     * The second pass: references whose target did not exist yet on the first. This is what puts a tenant under its
     * parent and a menu item under its folder.
     */
    int fixUpReferences(List<String> hints) {
        int pulled = 0;
        TransactionTemplate ownTransaction = new TransactionTemplate(transactions);
        ownTransaction.setPropagationBehavior(TransactionTemplate.PROPAGATION_REQUIRES_NEW);
        for (var pending : run.pendingReferences) {
            Long target = db.firstId(pending.reference().sql(), pending.value());
            if (target == null) {
                // Still not there after the whole import: the file names something this repository does not carry.
                hints.add(pending.table() + " #" + pending.id() + ": "
                        + pending.reference().key() + " '" + pending.value() + "' not found here");
                continue;
            }
            try {
                ownTransaction.executeWithoutResult(status -> {
                    db.em().createNativeQuery("UPDATE " + pending.table()
                            + " SET " + pending.reference().column() + " = :z WHERE id = :id")
                            .setParameter("z", target).setParameter("id", pending.id()).executeUpdate();
                    db.em().flush();
                });
                pulled++;
            } catch (Exception e) {
                hints.add(pending.table() + " #" + pending.id() + ": " + pending.reference().key()
                        + " could not be set - " + rootCause(e));
            }
        }
        run.pendingReferences.clear();
        return pulled;
    }

    /** Second pass for page routes; returns how many were resolved now. */
    int fixUpRoutes(List<String> hints) {
        int pulled = 0;
        TransactionTemplate ownTransaction = new TransactionTemplate(transactions);
        ownTransaction.setPropagationBehavior(TransactionTemplate.PROPAGATION_REQUIRES_NEW);
        Map<String, Long> pageIdsByUuid = run.openRoutes.isEmpty() ? Map.of() : db.pageIds();
        for (PendingRoute pending : run.openRoutes) {
            String local = LayoutReferences.appbuilderPathsToIds(pending.value(), pageIdsByUuid);
            java.util.Set<String> isMissing = LayoutReferences.unknownAppbuilderPages(local, Map.of());
            if (!Objects.equals(local, pending.value())) {
                try {
                    ownTransaction.executeWithoutResult(status -> {
                        db.em().createNativeQuery("UPDATE " + pending.table()
                                        + " SET " + pending.column() + " = :z WHERE id = :id")
                                .setParameter("z", local).setParameter("id", pending.id()).executeUpdate();
                        db.em().flush();
                    });
                    pulled++;
                } catch (Exception e) {
                    hints.add(pending.table() + " #" + pending.id() + ": " + pending.column()
                            + " could not be set - " + rootCause(e));
                    continue;
                }
            }
            if (!isMissing.isEmpty()) {
                hints.add(pending.table() + " #" + pending.id() + ": " + pending.column() + " '" + pending.value()
                        + "' routes to a page not found here " + isMissing + " - kept as it came");
            }
        }
        run.openRoutes.clear();
        return pulled;
    }
}
