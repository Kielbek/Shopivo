package pl.shopivo.shared.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.concurrent.ThreadPoolTaskExecutor;

/**
 * Executor of {@code @Async} work — in practice the event listeners that send e-mails, invoices and integrations
 * after a commit. With virtual threads Spring Boot would start every such task at once; after an SMTP outage the
 * outbox resubmits hundreds of them together and they took the whole database pool (measured: 20/20 connections
 * busy, shop requests and the listeners themselves timing out). A fixed number of workers keeps most of the pool
 * for requests; the rest wait in the queue. If the queue is ever full the task is rejected, its outbox entry stays
 * incomplete and {@link SchedulingConfiguration.EventRedelivery} retries it later — nothing is lost.
 */
@Configuration(proxyBeanMethods = false)
public class AsyncConfiguration {

    @Bean(name = {"applicationTaskExecutor", "taskExecutor"})
    ThreadPoolTaskExecutor applicationTaskExecutor(@Value("${shopivo.async.workers:8}") int workers,
                                                   @Value("${shopivo.async.queue-capacity:10000}") int queueCapacity) {
        ThreadPoolTaskExecutor executor = new ThreadPoolTaskExecutor();
        executor.setCorePoolSize(workers);
        executor.setMaxPoolSize(workers);
        executor.setQueueCapacity(queueCapacity);
        executor.setThreadNamePrefix("async-");
        executor.setWaitForTasksToCompleteOnShutdown(true);
        executor.setAwaitTerminationSeconds(30);
        return executor;
    }
}
