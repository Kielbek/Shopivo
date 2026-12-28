package pl.shopivo.users.internal;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import pl.shopivo.users.PlatformRole;

public interface UserRepository extends JpaRepository<UserEntity, UUID> {

    Optional<UserEntity> findByEmail(String email);

    boolean existsByEmail(String email);

    /**
     * Accounts on the same Gmail mailbox as the given one: Gmail ignores dots and anything after "+" in the local
     * part, and googlemail.com is the same domain. {@code local} is already in that canonical form.
     */
    @Query(value = """
            select * from users
            where lower(split_part(cast(email as text), '@', 2)) in ('gmail.com', 'googlemail.com')
              and replace(split_part(split_part(lower(cast(email as text)), '@', 1), '+', 1), '.', '') = :local
            """, nativeQuery = true)
    java.util.List<UserEntity> findOnGmailMailbox(@Param("local") String local);

    boolean existsByPlatformRole(PlatformRole role);

    long countByPlatformRoleAndStatus(PlatformRole role, pl.shopivo.users.UserStatus status);

    java.util.List<UserEntity> findByPlatformRoleIsNotNullOrderByCreatedAtAsc();

    long countByCreatedAtAfter(Instant since);

    /** Rows of [local date (Europe/Warsaw), count] for accounts created since the given instant. */
    @Query(value = """
            select cast(date_trunc('day', created_at at time zone 'Europe/Warsaw') as date) as day, count(*)
            from users where created_at >= :since group by 1 order by 1
            """, nativeQuery = true)
    java.util.List<Object[]> countPerDaySince(@Param("since") Instant since);

    Page<UserEntity> findAllByOrderByCreatedAtDesc(Pageable pageable);

    @Query("""
            select u from UserEntity u
            where lower(cast(u.email as string)) like concat('%', :q, '%')
               or lower(concat(u.firstName, ' ', u.lastName)) like concat('%', :q, '%')
            order by u.createdAt desc
            """)
    Page<UserEntity> search(@Param("q") String query, Pageable pageable);
}
