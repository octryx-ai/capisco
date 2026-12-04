package ai.octryx.capisco.security;

import ai.octryx.capisco.user.User;
import ai.octryx.capisco.user.UserRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.stream.Collectors;

@Service
public class RepositoryUserDetailsService implements UserDetailsService {

    @Autowired
    UserRepository userRepository;

    /**
     * The current session stamp of an active user (see {@link User#sessionStamp()}).
     *
     * @throws UsernameNotFoundException when the user does not exist or is inactive -
     *         callers treat that as "no valid session" (fail closed)
     */
    @Transactional(readOnly = true)
    public String currentSessionStamp(String username) throws UsernameNotFoundException {
        User user = userRepository.findByUsername(username)
                .orElseThrow(() -> new UsernameNotFoundException("User Not Found with username: " + username));
        if (!user.isActive()) {
            throw new UsernameNotFoundException("User account is inactive: " + username);
        }
        return user.sessionStamp();
    }

    @Override
    @Transactional
    public UserDetails loadUserByUsername(String username) throws UsernameNotFoundException {
        User user = userRepository.findByUsername(username) 
                .orElseThrow(() -> new UsernameNotFoundException("User Not Found with username: " + username));

        // Check if user is active
        if (!user.isActive()) {
            throw new UsernameNotFoundException("User account is inactive: " + username);
        }

        List<GrantedAuthority> authorities = user.getRoles().stream()
                .map(role -> new SimpleGrantedAuthority("ROLE_" + role)) // Prefix roles with ROLE_
                .collect(Collectors.toList());

        return new org.springframework.security.core.userdetails.User(
                user.getUsername(), // Use username as the principal's identifier
                user.getPassword(),
                user.isActive(), // Use the isActive status
                true, // accountNonExpired
                true, // credentialsNonExpired
                true, // accountNonLocked
                authorities);
    }
}
