import { defineCollection } from 'astro:content';
import { z } from 'astro/zod';
import { docsLoader } from '@astrojs/starlight/loaders';
import { docsSchema } from '@astrojs/starlight/schema';

const text = z.string().trim().min(1);
const topic = z.object({
	id: text,
	title: text,
	description: text,
	link: text.regex(/^\/(?!\/)[^\s\\]*$/, 'Use a local path starting with one slash'),
});
const directory = z.object({
	label: text,
	navigationLabel: text,
	groups: z.array(z.object({ heading: text, topics: z.array(topic).min(1) })).min(1),
});

export const collections = {
	docs: defineCollection({
		loader: docsLoader(),
		schema: docsSchema({ extend: z.object({ directory: directory.optional() }) }),
	}),
};
