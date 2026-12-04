package ai.octryx.capisco.util;

import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

@Component
@Converter
public class EncryptDecryptConverter implements AttributeConverter<String, String> {

    private static SecretEncryption secretEncryption;

    @Autowired
    public void setSecretEncryption(SecretEncryption secretEncryption) {
        EncryptDecryptConverter.secretEncryption = secretEncryption;
    }

    @Override
    public String convertToDatabaseColumn(String attribute) {
        if (attribute == null) return null;
        return secretEncryption.encrypt(attribute);
    }

    @Override
    public String convertToEntityAttribute(String dbData) {
        if (dbData == null) return null;
        return secretEncryption.decrypt(dbData);
    }
}
