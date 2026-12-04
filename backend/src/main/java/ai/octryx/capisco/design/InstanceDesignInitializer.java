package ai.octryx.capisco.design;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** Idempotent seed after ORM schema update; never replaces saved colours on restart. */
@Component
public class InstanceDesignInitializer implements ApplicationRunner {
    private final JdbcTemplate jdbc;
    public InstanceDesignInitializer(JdbcTemplate jdbc) { this.jdbc=jdbc; }
    @Override @Transactional
    public void run(ApplicationArguments args) throws Exception {
        String product;
        try(var connection=jdbc.getDataSource().getConnection()) { product=connection.getMetaData().getDatabaseProductName(); }
        if(product.equals("PostgreSQL")) jdbc.update("INSERT INTO instance_design(id,tokens,revision) VALUES(1,'{}',0) ON CONFLICT(id) DO NOTHING");
        else jdbc.update("INSERT INTO instance_design(id,tokens,revision) SELECT 1,'{}',0 WHERE NOT EXISTS (SELECT 1 FROM instance_design WHERE id=1)");
    }
}
