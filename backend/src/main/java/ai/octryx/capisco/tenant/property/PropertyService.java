package ai.octryx.capisco.tenant.property;

import jakarta.persistence.EntityNotFoundException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Optional;

@Service
public class PropertyService {

    private final PropertyRepository propertyRepository;
    // Inject TenantService later if needed for validation (e.g., check if property is in use)
    // private final TenantService tenantService;

    @Autowired
    public PropertyService(PropertyRepository propertyRepository) {
        this.propertyRepository = propertyRepository;
    }

    @Transactional(readOnly = true)
    public List<Property> findAllPropertiesOrdered() {
        return propertyRepository.findAllByOrderByDisplayOrderAsc();
    }

    @Transactional(readOnly = true)
    public Optional<Property> findPropertyById(Long id) {
        return propertyRepository.findById(id);
    }

    @Transactional
    public Property createProperty(Property property) {
        if (propertyRepository.existsByName(property.getName())) {
            throw new IllegalArgumentException("Property with name '" + property.getName() + "' already exists.");
        }
        String key = property.getKey() == null ? "" : property.getKey().trim();
        if (!TenantPropertyValueCodec.KEY.matcher(key).matches()) {
            throw new IllegalArgumentException("The key of a property is required: lower case letters, "
                    + "digits and underscores, starting with a letter (e.g. reference_currency).");
        }
        if (propertyRepository.existsByKey(key)) {
            throw new IllegalArgumentException("Property with key '" + key + "' already exists.");
        }
        property.setKey(key);
        property.setCardinality(cardinalityOf(property.getCardinality()));
        // Assign the next display order
        int nextOrder = propertyRepository.findMaxDisplayOrder().orElse(-1) + 1;
        property.setDisplayOrder(nextOrder);
        return propertyRepository.save(property);
    }

    @Transactional
    public Property updateProperty(Long id, Property propertyDetails) {
        Property existingProperty = propertyRepository.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Property not found with id: " + id));

        // Check for name conflict
        Optional<Property> conflictingProperty = propertyRepository.findByNameAndIdNot(propertyDetails.getName(), id);
        if (conflictingProperty.isPresent()) {
            throw new IllegalArgumentException("Another property with name '" + propertyDetails.getName() + "' already exists.");
        }

        /* The key is what runtime consumers bind to. */
        if (propertyDetails.getKey() != null && !propertyDetails.getKey().isBlank()
                && !propertyDetails.getKey().trim().equals(existingProperty.getKey())) {
            throw new IllegalArgumentException("The key of a property cannot be changed once it "
                    + "exists - consumers bind to it. Create a new property instead.");
        }
        String cardinality = propertyDetails.getCardinality() == null
                ? existingProperty.getCardinality() : cardinalityOf(propertyDetails.getCardinality());
        if (!cardinality.equals(existingProperty.getCardinality())
                && propertyRepository.hasValues(id)) {
            throw new IllegalArgumentException("Tenants already hold values for this property; "
                    + "changing between one and several values would reread them.");
        }

        existingProperty.setName(propertyDetails.getName());
        existingProperty.setType(propertyDetails.getType());
        existingProperty.setRequired(propertyDetails.isRequired());
        existingProperty.setCardinality(cardinality);
        // displayOrder is managed separately by move operations

        return propertyRepository.save(existingProperty);
    }

    @Transactional
    public void deleteProperty(Long id) {
        if (!propertyRepository.existsById(id)) {
            throw new EntityNotFoundException("Property not found with id: " + id);
        }
        propertyRepository.deleteValues(id);
        propertyRepository.deleteById(id);
        // Consider re-ordering remaining properties if needed, though gaps are usually acceptable.
    }

    @Transactional
    public void moveProperty(Long propertyId, String direction) {
        List<Property> properties = findAllPropertiesOrdered();
        Property propertyToMove = properties.stream()
                .filter(p -> p.getId().equals(propertyId))
                .findFirst()
                .orElseThrow(() -> new EntityNotFoundException("Property not found with id: " + propertyId));

        int currentIndex = properties.indexOf(propertyToMove);

        if ("up".equalsIgnoreCase(direction) && currentIndex > 0) {
            // Swap displayOrder with the previous property
            Property previousProperty = properties.get(currentIndex - 1);
            swapDisplayOrder(propertyToMove, previousProperty);
        } else if ("down".equalsIgnoreCase(direction) && currentIndex < properties.size() - 1) {
            // Swap displayOrder with the next property
            Property nextProperty = properties.get(currentIndex + 1);
            swapDisplayOrder(propertyToMove, nextProperty);
        }
        // No action if already at the top/bottom or invalid direction
    }

    private static String cardinalityOf(String requested) {
        String value = requested == null || requested.isBlank() ? TenantPropertyValueCodec.ONE : requested.trim();
        if (!TenantPropertyValueCodec.isCardinality(value)) {
            throw new IllegalArgumentException("Cardinality must be 'one' or 'many'.");
        }
        return value;
    }

    private void swapDisplayOrder(Property prop1, Property prop2) {
        Integer tempOrder = prop1.getDisplayOrder();
        prop1.setDisplayOrder(prop2.getDisplayOrder());
        prop2.setDisplayOrder(tempOrder);
        propertyRepository.save(prop1);
        propertyRepository.save(prop2);
    }
}
