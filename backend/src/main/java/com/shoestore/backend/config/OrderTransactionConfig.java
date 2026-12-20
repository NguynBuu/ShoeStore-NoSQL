package com.shoestore.backend.config;

import com.mongodb.MongoException;
import com.mongodb.ReadConcern;
import com.mongodb.ReadPreference;
import com.mongodb.TransactionOptions;
import com.mongodb.WriteConcern;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.mongodb.MongoDatabaseFactory;
import org.springframework.data.mongodb.MongoTransactionManager;

@Configuration
public class OrderTransactionConfig {
	@Bean
	MongoTransactionManager mongoTransactionManager(MongoDatabaseFactory factory) {
		TransactionOptions options = TransactionOptions.builder().readConcern(ReadConcern.SNAPSHOT)
				.writeConcern(WriteConcern.MAJORITY).readPreference(ReadPreference.primary()).build();
		return new MongoTransactionManager(factory, options) {
			@Override
			protected void doCommit(MongoTransactionObject transaction) {
				for (int attempt = 1; ; attempt++) {
					try {
						transaction.commitTransaction();
						return;
					} catch (MongoException ex) {
						if (!ex.hasErrorLabel(MongoException.UNKNOWN_TRANSACTION_COMMIT_RESULT_LABEL) || attempt == 3) {
							throw ex;
						}
					}
				}
			}
		};
	}
}
